import "dotenv/config";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { z } from "zod";
import { createDb } from "../src/server/db-client";
import { hashPassword, MIN_PASSWORD_LENGTH } from "../src/server/password";

/**
 * Membuat akun Developer atau Dosen Koordinator, atau mengganti kata sandinya.
 * Kata sandi diketik di terminal, tidak ditampilkan, dan tidak pernah ditulis ke berkas.
 */
const ROLES = {
  "1": { role: "DEVELOPER", name: "Developer" },
  "2": { role: "COORDINATOR_ADMIN", name: "Dosen Koordinator" },
} as const;

let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const reader = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = reader[Symbol.asyncIterator]();

async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden) process.stdout.write("\n");
  if (done) throw new Error("Dibatalkan.");
  return hidden ? value : value.trim();
}

const db = createDb();
try {
  const choice = ROLES[(await ask("Akun apa? 1 = Developer, 2 = Dosen Koordinator: ")) as keyof typeof ROLES];
  if (!choice) throw new Error("Pilih 1 atau 2.");
  const email = z.email("Alamat email tidak sah.").parse((await ask("Email: ")).toLowerCase());

  const existing = await db.user.findUnique({ where: { email } });
  if (existing && (existing.isDemoSandbox || existing.role !== choice.role)) {
    throw new Error("Email ini sudah dipakai akun dengan peran lain. Satu email hanya untuk satu peran.");
  }
  if (existing) console.log(`Akun ${choice.name} ini sudah ada. Kata sandinya akan diganti.`);

  const password = await ask(`Kata sandi, sedikitnya ${MIN_PASSWORD_LENGTH} karakter (tidak terlihat): `, true);
  if (password.length < MIN_PASSWORD_LENGTH || password.length > 200) {
    throw new Error(`Kata sandi harus sedikitnya ${MIN_PASSWORD_LENGTH} karakter.`);
  }
  if (password !== (await ask("Ulangi kata sandi: ", true))) throw new Error("Kedua kata sandi belum sama.");

  const passwordHash = await hashPassword(password);
  if (existing) await db.user.update({ where: { id: existing.id }, data: { passwordHash } });
  else {
    await db.user.create({
      data: { email, name: choice.name, role: choice.role, emailVerified: new Date(), passwordHash },
    });
  }
  console.log(`Selesai. Masuk lewat ${new URL("/masuk", process.env.APP_URL || "http://localhost:3000")}`);
} catch (error) {
  const message = error instanceof z.ZodError ? error.issues[0].message : error instanceof Error ? error.message : error;
  console.error(`Belum berhasil: ${message}`);
  process.exitCode = 1;
} finally {
  reader.close();
  await db.$disconnect();
}
