import { getService, SERVICES, type ServiceId, type SettingKey } from "@/lib/service-settings";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db } from "@/server/db";
import { getEnv } from "@/server/env";
import { verifyPassword } from "@/server/password";
import { createRateLimiter } from "@/server/rate-limit";
import { seal } from "@/server/secret-box";
import { forgetSettings, readStored, settingsSecret } from "@/server/settings";

export function assertDeveloper(user: CurrentUser) {
  if (user.role !== "DEVELOPER" || user.isDemoSandbox) {
    throw new AccessError(403, "Bagian ini hanya untuk Developer.");
  }
}

export type SettingSource = "BROWSER" | "ENV" | "EMPTY" | "UNREADABLE";
export interface SettingView {
  key: SettingKey;
  source: SettingSource;
  /** Selalu kosong untuk rahasia. */
  value: string;
}

export async function listSettings(db: Db, user: CurrentUser): Promise<Record<SettingKey, SettingView>> {
  assertDeveloper(user);
  const env = getEnv();
  const stored = await readStored(db);
  const views = SERVICES.flatMap((service) => service.fields).map(({ key, secret }): SettingView => {
    const own = stored.values[key];
    const source: SettingSource =
      own !== undefined ? "BROWSER" : stored.unreadable.includes(key) ? "UNREADABLE" : env[key] ? "ENV" : "EMPTY";
    return { key, source, value: secret ? "" : (own ?? env[key] ?? "") };
  });
  return Object.fromEntries(views.map((view) => [view.key, view])) as Record<SettingKey, SettingView>;
}

const allowPassword = createRateLimiter("sandi-developer", 8, 15 * 60_000);

/** Pengaturan email dapat dipakai membajak tautan masuk, jadi sesi yang terbuka saja tidak cukup. */
export async function confirmPassword(db: Db, user: CurrentUser, password: string) {
  if (!(await allowPassword(user.id))) throw new AccessError(403, "Terlalu banyak percobaan. Tunggu 15 menit.");
  const { passwordHash } = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await verifyPassword(password.slice(0, 200), passwordHash))) {
    throw new AccessError(403, "Kata sandi Anda tidak cocok. Tidak ada yang diubah.");
  }
}

/**
 * Rahasia yang dikosongkan berarti tidak diubah. Isian biasa yang dikosongkan, atau yang
 * sama dengan `.env`, kembali mengikuti `.env`.
 */
export async function saveService(
  db: Db,
  user: CurrentUser,
  id: ServiceId,
  input: Partial<Record<SettingKey, string>>,
  password: string,
): Promise<number> {
  assertDeveloper(user);
  await confirmPassword(db, user, password);
  const env = getEnv();
  const { values, unreadable } = await readStored(db);

  const writes: { key: SettingKey; value: string }[] = [];
  const removals: SettingKey[] = [];
  for (const { key, label, secret, check } of getService(id).fields) {
    const value = (input[key] ?? "").trim();
    const isStored = values[key] !== undefined || unreadable.includes(key);
    if (!value) {
      if (!secret && isStored) removals.push(key);
      continue;
    }
    const result = check.safeParse(value);
    if (!result.success) throw new AccessError(422, `${label}: ${result.error.issues[0].message}`);
    if (value === values[key]) continue;
    if (value === env[key]) {
      if (isStored) removals.push(key);
      continue;
    }
    writes.push({ key, value });
  }
  const keys = [...writes.map((row) => row.key), ...removals];
  if (keys.length === 0) return 0;

  const master = settingsSecret();
  await db.$transaction([
    ...writes.map(({ key, value: plain }) => {
      const value = seal(master, key, plain);
      return db.serviceSetting.upsert({ where: { key }, create: { key, value }, update: { value } });
    }),
    db.serviceSetting.deleteMany({ where: { key: { in: removals } } }),
    db.serviceSettingLog.create({ data: { actor: user.email, action: "Disimpan", keys } }),
  ]);
  forgetSettings();
  return keys.length;
}

/** Menghapus isian dari browser. Bila `.env` memuat nilainya, nilai itu berlaku lagi. */
export async function clearService(db: Db, user: CurrentUser, id: ServiceId, password: string): Promise<number> {
  assertDeveloper(user);
  await confirmPassword(db, user, password);
  const keys = getService(id).fields.map((field) => field.key);
  const count = await db.$transaction(async (tx) => {
    const rows = await tx.serviceSetting.findMany({ where: { key: { in: keys } }, select: { key: true } });
    if (rows.length === 0) return 0;
    await tx.serviceSetting.deleteMany({ where: { key: { in: keys } } });
    await tx.serviceSettingLog.create({
      data: { actor: user.email, action: "Dihapus", keys: rows.map((row) => row.key) },
    });
    return rows.length;
  });
  forgetSettings();
  return count;
}

export async function listChanges(db: Db, user: CurrentUser) {
  assertDeveloper(user);
  return db.serviceSettingLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 });
}
