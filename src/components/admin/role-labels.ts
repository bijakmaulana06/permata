import type { Role } from "@/generated/prisma/enums";

export const ROLE_LABEL: Record<Role, string> = {
  STUDENT: "Mahasiswa",
  LECTURER: "Dosen",
  COORDINATOR_ADMIN: "Dosen Koordinator",
  DEVELOPER: "Developer",
};

/** Peran yang dapat diberikan Dosen Koordinator. Akun Developer hanya dibuat dari server. */
export const ASSIGNABLE_ROLES = ["STUDENT", "LECTURER", "COORDINATOR_ADMIN"] as const satisfies readonly Role[];
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const ROLE_EFFECT: Record<Role, string> = {
  STUDENT: "Hanya dapat mengikuti kelas dan bekerja dalam tim.",
  LECTURER: "Dapat membuat kelas, menilai mahasiswa, dan mengundang Guru Mitra.",
  COORDINATOR_ADMIN: "Dapat membuka semua kelas, mengubah rubrik, dan mengatur peran semua orang.",
  DEVELOPER: "Dapat mengatur kunci dan layanan, tanpa akses ke data kelas.",
};
