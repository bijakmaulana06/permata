import { AccessError, isStaff, type CurrentUser } from "./access";
import type { Db, Tx } from "./db";

/** Kelas yang diikuti mahasiswa. Sandbox dan kelas nyata tidak pernah tercampur. */
export async function getStudentClass(db: Db | Tx, user: CurrentUser, classId: string) {
  const classroom = await db.classroom.findFirst({
    where: {
      id: classId,
      isDemoSandbox: user.isDemoSandbox,
      enrollments: { some: { userId: user.id, isActive: true } },
    },
  });
  if (!classroom) throw new AccessError(404, "Kelas tidak ditemukan.");
  return classroom;
}

/** Kelas yang diampu Dosen. Dosen Koordinator dapat membuka semua kelas di sisi sandbox yang sama. */
export async function getStaffClass(db: Db | Tx, user: CurrentUser, classId: string) {
  if (!isStaff(user)) throw new AccessError(404, "Kelas tidak ditemukan.");
  const classroom = await db.classroom.findFirst({
    where: {
      id: classId,
      isDemoSandbox: user.isDemoSandbox,
      ...(user.role === "LECTURER" ? { lecturers: { some: { userId: user.id } } } : {}),
    },
  });
  if (!classroom) throw new AccessError(404, "Kelas tidak ditemukan.");
  return classroom;
}
