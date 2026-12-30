import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { AccessError } from "./access";
import type { Db } from "./db";
import { hashPassword, MIN_PASSWORD_LENGTH } from "./password";
import { ensureDemo } from "./seed/demo";
import { seedMaster } from "./seed/master";
import { isDemoEnabled } from "./env";

export const setupSchema = z.object({
  code: z.string().trim(),
  email: z.string().trim().toLowerCase().pipe(z.email("Alamat email tidak sah.")),
  password: z.string().min(MIN_PASSWORD_LENGTH, `Kata sandi harus sedikitnya ${MIN_PASSWORD_LENGTH} karakter.`).max(200),
});

/** Halaman penyiapan hanya terbuka selama belum ada akun Developer dan kodenya diatur. */
export async function isSetupOpen(db: Db): Promise<boolean> {
  return Boolean(process.env.SETUP_CODE) && (await db.user.count({ where: { role: "DEVELOPER" } })) === 0;
}

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Mengisi data dasar dan membuat akun Developer pertama. */
export async function runSetup(db: Db, input: z.infer<typeof setupSchema>): Promise<void> {
  const code = process.env.SETUP_CODE;
  if (!code || !timingSafeEqual(digest(input.code), digest(code))) throw new AccessError(403, "Kode penyiapan tidak cocok.");
  if (!(await isSetupOpen(db))) throw new AccessError(409, "Penyiapan sudah selesai. Silakan masuk.");
  await seedMaster(db);
  if (isDemoEnabled()) await ensureDemo(db);
  const passwordHash = await hashPassword(input.password);
  await db.$transaction(async (tx) => {
    // Dua penyiapan bersamaan dilayani bergiliran, dan yang kedua ditolak.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727018)`;
    if ((await tx.user.count({ where: { role: "DEVELOPER" } })) > 0) throw new AccessError(409, "Penyiapan sudah selesai. Silakan masuk.");
    await tx.user.create({
      data: { email: input.email, name: "Developer", role: "DEVELOPER", emailVerified: new Date(), passwordHash },
    });
  });
}
