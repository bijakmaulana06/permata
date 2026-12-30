"use server";

import { signOut } from "@/auth";
import { requireUser } from "@/server/session";
import { getDb } from "@/server/db";
import { hashPassword, MIN_PASSWORD_LENGTH, verifyPassword } from "@/server/password";

export interface PasswordState {
  error?: string;
  success?: string;
}

export async function setPassword(_state: PasswordState, form: FormData): Promise<PasswordState> {
  const user = await requireUser();
  if (user.isDemoSandbox) return { error: "Akun demo tidak memakai kata sandi." };

  const next = String(form.get("password") ?? "");
  if (next.length < MIN_PASSWORD_LENGTH || next.length > 200) {
    return { error: `Gunakan sedikitnya ${MIN_PASSWORD_LENGTH} karakter.` };
  }
  if (next !== form.get("confirmation")) return { error: "Kedua kata sandi belum sama." };

  const db = getDb();
  const { passwordHash } = await db.user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (passwordHash && !(await verifyPassword(String(form.get("current") ?? ""), passwordHash))) {
    return { error: "Kata sandi saat ini tidak cocok." };
  }
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
  return { success: "Kata sandi tersimpan." };
}

export async function logout() {
  await signOut({ redirectTo: "/masuk" });
}
