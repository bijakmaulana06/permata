import { z } from "zod";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStudentClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";

export const joinSchema = z.object({
  code: z.string().trim().toUpperCase().min(4).max(20),
  studentNumber: z.string().trim().max(40).optional(),
});
export const nameSchema = z.object({ name: z.string().trim().min(3).max(80) });
export const reminderSchema = z.object({
  classId: z.string().min(1),
  choice: z.enum(["EVENING_BEFORE", "MORNING_OF", "DAY_BEFORE", "OFF"]),
});

/** Kelas aktif mahasiswa di sisi sandbox yang sama. Kelas terbaru di depan, arsip di belakang. */
export async function listStudentClasses(db: Db | Tx, user: CurrentUser) {
  const enrollments = await db.enrollment.findMany({
    where: { userId: user.id, isActive: true, class: { isDemoSandbox: user.isDemoSandbox } },
    include: { class: true },
    orderBy: { joinedAt: "desc" },
  });
  return enrollments
    .map(({ class: item, reminderChoice }) => ({
      id: item.id,
      name: item.name,
      courseName: item.courseName,
      semester: item.semester,
      isArchived: item.archivedAt !== null,
      reminderChoice,
    }))
    .sort((a, b) => Number(a.isArchived) - Number(b.isArchived));
}
export type StudentClass = Awaited<ReturnType<typeof listStudentClasses>>[number];

/** Seperti `getStudentClass`, tetapi menolak perubahan pada kelas yang sudah diarsipkan. */
export async function getWritableClass(db: Db | Tx, user: CurrentUser, classId: string) {
  const classroom = await getStudentClass(db, user, classId);
  if (classroom.archivedAt) throw new AccessError(409, "Kelas ini sudah diarsipkan dan hanya dapat dibaca.");
  return classroom;
}

/**
 * Bergabung lewat Kode Kelas. Kode kelas sandbox dijawab sama dengan kode yang
 * tidak ada, dan mahasiswa yang dinonaktifkan Dosen tidak dapat masuk kembali.
 */
export async function joinClass(db: Db, user: CurrentUser, input: z.infer<typeof joinSchema>) {
  const classroom = await db.classroom.findFirst({
    where: { joinCode: input.code, isDemoSandbox: user.isDemoSandbox, archivedAt: null },
  });
  if (!classroom) throw new AccessError(404, "Kode kelas tidak ditemukan. Periksa kembali kode dari dosen Anda.");
  await enroll(db, user, classroom.id, input.studentNumber || null);
  return { classId: classroom.id, name: classroom.name };
}

async function enroll(db: Db, user: CurrentUser, classId: string, studentNumber: string | null) {
  await db.$transaction(async (tx) => {
    await tx.enrollment.createMany({
      data: { classId, userId: user.id, studentNumber },
      skipDuplicates: true,
    });
    const enrollment = await tx.enrollment.findUniqueOrThrow({
      where: { classId_userId: { classId, userId: user.id } },
    });
    if (!enrollment.isActive) {
      throw new AccessError(403, "Keikutsertaan Anda di kelas ini dinonaktifkan. Hubungi dosen Anda.");
    }
    await tx.classInvite.updateMany({
      where: { classId, email: { equals: user.email, mode: "insensitive" }, acceptedAt: null },
      data: { acceptedAt: new Date() },
    });
  });
}

/** Undangan dari daftar email Dosen diterima begitu pemilik email masuk. Aman diulang. */
export async function acceptInvites(db: Db, user: CurrentUser): Promise<number> {
  const invites = await db.classInvite.findMany({
    where: {
      email: { equals: user.email, mode: "insensitive" },
      acceptedAt: null,
      class: { isDemoSandbox: user.isDemoSandbox, archivedAt: null },
      NOT: { class: { enrollments: { some: { userId: user.id, isActive: false } } } },
    },
  });
  for (const invite of invites) await enroll(db, user, invite.classId, null);
  return invites.length;
}

export async function saveName(db: Db, user: CurrentUser, input: z.infer<typeof nameSchema>) {
  if (user.isDemoSandbox) throw new AccessError(403, "Nama akun demo tidak dapat diubah.");
  await db.user.update({ where: { id: user.id }, data: { name: input.name } });
}

export async function setReminder(db: Db, user: CurrentUser, input: z.infer<typeof reminderSchema>) {
  await getWritableClass(db, user, input.classId);
  await db.enrollment.update({
    where: { classId_userId: { classId: input.classId, userId: user.id } },
    data: { reminderChoice: input.choice },
  });
}
