import type { CurrentUser } from "@/server/access";
import { DEMO_EMAILS, DEMO_TEACHER_TOKEN } from "@/server/seed/demo";

/** Peran yang masuk lewat akun simulasi. Guru Mitra cukup memakai tautan undangan. */
export type DemoAccount = keyof typeof DEMO_EMAILS;
export type DemoRole = DemoAccount | "teacher";

export const DEMO_HOME: Record<DemoRole, string> = {
  student: "/mahasiswa",
  lecturer: "/dosen",
  teacher: `/validasi/${DEMO_TEACHER_TOKEN}`,
  coordinator: "/admin",
};

export function isDemoAccount(value: unknown): value is DemoAccount {
  return typeof value === "string" && Object.hasOwn(DEMO_EMAILS, value);
}

/** Akun simulasi yang sedang dipakai, atau null untuk pengguna nyata dan pengunjung. */
export function demoAccountOf(user: Pick<CurrentUser, "email" | "isDemoSandbox"> | null): DemoAccount | null {
  if (!user?.isDemoSandbox) return null;
  const match = Object.entries(DEMO_EMAILS).find(([, email]) => email === user.email);
  return match ? (match[0] as DemoAccount) : null;
}
