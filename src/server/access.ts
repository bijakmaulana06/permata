import type { User } from "@/generated/prisma/client";
import type { Db } from "./db";

export class AccessError extends Error {
  constructor(
    readonly status: 401 | 403 | 404 | 409 | 422,
    message: string,
  ) {
    super(message);
  }
}

export type CurrentUser = Pick<User, "id" | "name" | "email" | "role" | "isDemoSandbox">;

/** Hanya Dosen dan Dosen Koordinator. Peran lain, termasuk Developer, tidak membuka data kelas. */
export const isStaff = (user: Pick<CurrentUser, "role">) =>
  user.role === "LECTURER" || user.role === "COORDINATOR_ADMIN";

export type WorkAccess = "MEMBER" | "STAFF";

/**
 * Akses ke ruang tim. Data sandbox dan data nyata dipisah di sini: pengguna demo
 * tidak dapat membuka tim nyata, dan pengguna nyata tidak dapat membuka tim demo.
 */
export async function getWorkAccess(db: Db, user: CurrentUser, workId: string) {
  const work = await db.teamStageWork.findFirst({
    where: { id: workId, team: { class: { isDemoSandbox: user.isDemoSandbox } } },
    include: {
      team: {
        include: {
          members: { where: { userId: user.id, leftAt: null } },
          class: { include: { lecturers: { where: { userId: user.id } } } },
        },
      },
    },
  });
  if (!work) throw new AccessError(404, "Ruang kerja tim tidak ditemukan.");

  const isClassStaff =
    user.role === "COORDINATOR_ADMIN" || (user.role === "LECTURER" && work.team.class.lecturers.length > 0);
  const access: WorkAccess | null = work.team.members.length > 0 ? "MEMBER" : isClassStaff ? "STAFF" : null;
  // Jawaban 404 yang sama, agar keberadaan tim lain tidak terbaca.
  if (!access) throw new AccessError(404, "Ruang kerja tim tidak ditemukan.");
  return { work, access };
}
