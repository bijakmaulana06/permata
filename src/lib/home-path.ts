import type { Role } from "@/generated/prisma/enums";

/** Halaman pertama setiap peran setelah masuk. */
export function homePathFor(role: Role): string {
  if (role === "STUDENT") return "/mahasiswa";
  if (role === "LECTURER") return "/dosen";
  if (role === "DEVELOPER") return "/developer";
  return "/admin";
}
