import { z } from "zod";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";

export const idSchema = z.string().min(1).max(64);
export const scoreSchema = z.number().int().min(1).max(4);

/** Transaksi panjang: menghitung ulang satu kelas penuh. */
export const LONG_TX = { timeout: 60_000, maxWait: 20_000 } as const;

/** Kelas arsip hanya dapat dibaca. */
export async function getEditableClass(db: Db | Tx, user: CurrentUser, classId: string) {
  const classroom = await getStaffClass(db, user, classId);
  if (classroom.archivedAt) {
    throw new AccessError(409, "Kelas ini sudah diarsipkan. Aktifkan kembali di Pengaturan sebelum mengubahnya.");
  }
  return classroom;
}

/** Mengantrekan perubahan yang tidak boleh berjalan bersamaan sampai transaksi selesai. */
export async function lockKey(tx: Tx, key: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
}

export async function notify(
  tx: Tx,
  userIds: readonly string[],
  message: { title: string; body: string; href: string },
) {
  if (userIds.length === 0) return;
  await tx.notification.createMany({ data: [...new Set(userIds)].map((userId) => ({ userId, ...message })) });
}

/** Mahasiswa aktif, urut nama, beserta tim aktifnya di kelas ini. */
export async function listActiveStudents(db: Db | Tx, classId: string) {
  const enrollments = await db.enrollment.findMany({
    where: { classId, isActive: true },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          teamMemberships: {
            where: { leftAt: null, team: { classId } },
            select: { team: { select: { id: true, number: true, name: true } } },
          },
        },
      },
    },
  });
  return enrollments
    .map((enrollment) => ({
      id: enrollment.user.id,
      name: enrollment.user.name ?? enrollment.user.email,
      email: enrollment.user.email,
      studentNumber: enrollment.studentNumber,
      reminderChoice: enrollment.reminderChoice,
      team: enrollment.user.teamMemberships[0]?.team ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "id"));
}

export async function requireActiveStudent(db: Db | Tx, classId: string, studentId: string) {
  const enrollment = await db.enrollment.findUnique({
    where: { classId_userId: { classId, userId: studentId } },
    include: { user: { select: { id: true, name: true, email: true } } },
  });
  if (!enrollment?.isActive) throw new AccessError(404, "Mahasiswa tidak ditemukan di kelas ini.");
  return { ...enrollment.user, name: enrollment.user.name ?? enrollment.user.email };
}
