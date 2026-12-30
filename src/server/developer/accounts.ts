import { randomInt } from "node:crypto";
import { z } from "zod";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db } from "@/server/db";
import { hashPassword } from "@/server/password";
import { assertDeveloper, confirmPassword } from "./services";

/** Akun yang dapat dibuat Developer dari browser. Mahasiswa mendaftar sendiri lewat undangan kelas. */
export const STAFF_ROLES = ["COORDINATOR_ADMIN", "LECTURER"] as const;

export const staffSchema = z.object({
  name: z.string().trim().min(2, "Isi nama lengkap.").max(120, "Nama paling banyak 120 karakter."),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Alamat email tidak sah.")),
  role: z.enum(STAFF_ROLES, "Pilih peran."),
});

/** Tanpa huruf dan angka yang mudah tertukar, karena sering dibacakan atau diketik ulang. */
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const createPassword = () =>
  Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => LETTERS[randomInt(LETTERS.length)]).join("")).join("-");

export async function listStaff(db: Db, user: CurrentUser) {
  assertDeveloper(user);
  return db.user.findMany({
    where: { isDemoSandbox: false, role: { in: [...STAFF_ROLES] } },
    orderBy: [{ role: "desc" }, { email: "asc" }],
    select: { id: true, name: true, email: true, role: true },
  });
}

export interface StaffResult {
  email: string;
  /** Hanya ada saat kata sandi baru dibuat. Tidak disimpan dan tidak dapat ditampilkan lagi. */
  password?: string;
}

/**
 * Membuat akun, atau menaikkan peran akun yang sudah ada tanpa mengubah cara masuknya.
 * Peran tidak pernah diturunkan dari sini; itu wewenang Dosen Koordinator.
 */
export async function addStaff(db: Db, user: CurrentUser, raw: z.input<typeof staffSchema>, confirm: string): Promise<StaffResult> {
  assertDeveloper(user);
  const input = staffSchema.safeParse(raw);
  if (!input.success) throw new AccessError(422, input.error.issues[0].message);
  await confirmPassword(db, user, confirm);
  const { name, email, role } = input.data;

  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.isDemoSandbox || existing.role === "DEVELOPER") {
      throw new AccessError(409, "Email ini tidak dapat dipakai. Gunakan email lain.");
    }
    if (existing.role === role) throw new AccessError(409, "Email ini sudah terdaftar dengan peran itu.");
    if (existing.role === "COORDINATOR_ADMIN") {
      throw new AccessError(409, "Email ini milik Dosen Koordinator. Perannya diubah lewat menu Pengguna di akun koordinator.");
    }
    await db.$transaction([
      db.user.update({ where: { id: existing.id }, data: { role, name: existing.name ?? name } }),
      db.serviceSettingLog.create({ data: { actor: user.email, action: "Peran dinaikkan", keys: [email] } }),
    ]);
    return { email };
  }

  const password = createPassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.create({ data: { name, email, role, emailVerified: new Date(), passwordHash } }),
    db.serviceSettingLog.create({ data: { actor: user.email, action: "Akun dibuat", keys: [email] } }),
  ]);
  return { email, password };
}

/** Untuk dosen yang lupa kata sandi. Kata sandi lama langsung tidak berlaku. */
export async function renewStaffPassword(db: Db, user: CurrentUser, userId: string, confirm: string): Promise<StaffResult> {
  assertDeveloper(user);
  await confirmPassword(db, user, confirm);
  const target = await db.user.findFirst({ where: { id: userId, isDemoSandbox: false, role: { in: [...STAFF_ROLES] } } });
  if (!target) throw new AccessError(404, "Akun tidak ditemukan.");
  const password = createPassword();
  const passwordHash = await hashPassword(password);
  await db.$transaction([
    db.user.update({ where: { id: target.id }, data: { passwordHash } }),
    db.serviceSettingLog.create({ data: { actor: user.email, action: "Kata sandi dibuat ulang", keys: [target.email] } }),
  ]);
  return { email: target.email, password };
}
