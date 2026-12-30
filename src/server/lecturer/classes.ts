import { randomInt } from "node:crypto";
import { z } from "zod";
import { AccessError, isStaff, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import type { SendMail } from "@/server/mail";
import { seedCurriculum } from "@/server/seed/curriculum";
import { fromWibInput } from "./format";
import { getEditableClass, idSchema, lockKey, LONG_TX } from "./scope";

const DAY = 86_400_000;
/** Tanpa 0/O, 1/I/L supaya mudah dibacakan di kelas. */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
const MAX_INVITES = 200;
/** Akun demo terbuka untuk umum, jadi jumlah kelasnya dibatasi. */
const MAX_SANDBOX_CLASSES = 6;
const MAIL_PARALLEL = 5;

const text = (max: number) => z.string().trim().min(1).max(max);
const wibDate = z.string().transform((value, ctx) => {
  const date = fromWibInput(value);
  if (date) return date;
  ctx.addIssue({ code: "custom", message: "Tanggal tidak sah." });
  return z.NEVER;
});
const optionalWibDate = z.union([z.literal("").transform(() => null), wibDate]);

export const classDetailsSchema = z.object({
  name: text(120),
  courseName: text(160),
  semester: text(80),
});
export const createClassSchema = classDetailsSchema.extend({ firstMeeting: wibDate });

export function makeJoinCode(): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

async function freeJoinCode(tx: Tx): Promise<string> {
  for (;;) {
    const joinCode = makeJoinCode();
    if (!(await tx.classroom.findUnique({ where: { joinCode } }))) return joinCode;
  }
}

function requireStaff(user: CurrentUser) {
  if (!isStaff(user)) throw new AccessError(403, "Hanya Dosen yang dapat mengelola kelas.");
}

export async function listClasses(db: Db, user: CurrentUser) {
  requireStaff(user);
  const rows = await db.classroom.findMany({
    where: {
      isDemoSandbox: user.isDemoSandbox,
      ...(user.role === "LECTURER" ? { lecturers: { some: { userId: user.id } } } : {}),
    },
    orderBy: [{ archivedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
    include: { _count: { select: { enrollments: { where: { isActive: true } }, teams: true } } },
  });
  return rows.map(({ _count, ...row }) => ({ ...row, studentCount: _count.enrollments, teamCount: _count.teams }));
}

export async function createClass(db: Db, user: CurrentUser, input: z.infer<typeof createClassSchema>) {
  requireStaff(user);
  const { firstMeeting, ...details } = input;
  return db.$transaction(async (tx) => {
    // Kunci ini juga menjaga pencarian kode kelas yang masih bebas.
    await lockKey(tx, "kelas-baru");
    if (user.isDemoSandbox) {
      const count = await tx.classroom.count({ where: { isDemoSandbox: true } });
      if (count >= MAX_SANDBOX_CLASSES) {
        throw new AccessError(409, "Batas kelas contoh sudah tercapai. Atur ulang data demo untuk mencoba lagi.");
      }
    }
    const classroom = await tx.classroom.create({
      data: {
        ...details,
        isDemoSandbox: user.isDemoSandbox,
        joinCode: await freeJoinCode(tx),
        lecturers: { create: { userId: user.id } },
      },
    });
    await seedCurriculum(tx, classroom.id, {
      startsAt: (n) => new Date(firstMeeting.getTime() + (n - 1) * 7 * DAY),
    });
    return classroom;
  }, LONG_TX);
}

export async function getClassSettings(db: Db, user: CurrentUser, classId: string) {
  const classroom = await getStaffClass(db, user, classId);
  const [meetings, stages, invites, lecturers, studentCount] = await Promise.all([
    db.meeting.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      select: { id: true, number: true, shortTitle: true, startsAt: true },
    }),
    db.stage.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      select: { id: true, number: true, name: true, assessmentDueAt: true },
    }),
    db.classInvite.findMany({ where: { classId }, orderBy: [{ acceptedAt: "asc" }, { email: "asc" }] }),
    db.classLecturer.findMany({ where: { classId }, include: { user: { select: { name: true, email: true } } } }),
    db.enrollment.count({ where: { classId, isActive: true } }),
  ]);
  return {
    classroom,
    meetings,
    stages,
    invites,
    lecturers: lecturers.map((row) => row.user.name ?? row.user.email),
    studentCount,
  };
}

export async function updateClassDetails(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof classDetailsSchema>,
) {
  await getEditableClass(db, user, classId);
  await db.classroom.update({ where: { id: classId }, data: input });
}

export async function renewJoinCode(db: Db, user: CurrentUser, classId: string): Promise<string> {
  const classroom = await getEditableClass(db, user, classId);
  // Kode kelas contoh dipakai panduan Mode Demo.
  if (classroom.isDemoSandbox) throw new AccessError(409, "Kode kelas contoh tidak dapat diganti.");
  return db.$transaction(async (tx) => {
    await lockKey(tx, "kelas-baru");
    const joinCode = await freeJoinCode(tx);
    await tx.classroom.update({ where: { id: classId }, data: { joinCode } });
    return joinCode;
  });
}

export async function setArchived(db: Db, user: CurrentUser, classId: string, archived: boolean) {
  await getStaffClass(db, user, classId);
  await db.classroom.update({ where: { id: classId }, data: { archivedAt: archived ? new Date() : null } });
}

/** Memisahkan daftar tempelan dari spreadsheet atau email. */
export function parseEmailList(raw: string): { emails: string[]; invalid: string[] } {
  const parts = raw
    .split(/[\s,;<>]+/)
    .map((part) => part.trim().toLowerCase())
    .filter(Boolean);
  const emails = new Set<string>();
  const invalid: string[] = [];
  for (const part of parts) {
    if (z.email().max(254).safeParse(part).success) emails.add(part);
    else if (part.includes("@")) invalid.push(part);
  }
  return { emails: [...emails], invalid };
}

export interface InviteOutcome {
  added: string[];
  alreadyInvited: number;
  alreadyEnrolled: number;
  invalid: string[];
}

export async function inviteStudents(
  db: Db,
  user: CurrentUser,
  classId: string,
  raw: string,
): Promise<InviteOutcome> {
  await getEditableClass(db, user, classId);
  const { emails, invalid } = parseEmailList(raw);
  if (emails.length === 0) throw new AccessError(422, "Belum ada alamat email yang sah dalam daftar itu.");
  if (emails.length > MAX_INVITES) throw new AccessError(422, `Undang paling banyak ${MAX_INVITES} email sekaligus.`);

  const enrolled = new Set(
    (
      await db.enrollment.findMany({
        where: { classId, isActive: true, user: { email: { in: emails } } },
        select: { user: { select: { email: true } } },
      })
    ).map((row) => row.user.email),
  );
  const candidates = emails.filter((email) => !enrolled.has(email));
  // `skipDuplicates` membuat dua Dosen yang mengundang bersamaan tetap aman.
  const created = await db.classInvite.createManyAndReturn({
    data: candidates.map((email) => ({ classId, email })),
    skipDuplicates: true,
  });
  return {
    added: created.map((row) => row.email),
    alreadyInvited: candidates.length - created.length,
    alreadyEnrolled: enrolled.size,
    invalid,
  };
}

/** Mengirim email undangan. Mengembalikan alamat yang gagal supaya dapat dikirim ulang. */
export async function mailClassInvites(
  db: Db,
  user: CurrentUser,
  classId: string,
  emails: readonly string[],
  options: { sendMail: SendMail | null; appUrl: string },
): Promise<{ sent: number; failed: string[] }> {
  const classroom = await getEditableClass(db, user, classId);
  const { sendMail } = options;
  // Data demo tidak pernah mengirim email ke alamat nyata.
  if (!sendMail || user.isDemoSandbox) return { sent: 0, failed: [] };
  const invites = await db.classInvite.findMany({ where: { classId, email: { in: [...emails] }, acceptedAt: null } });
  const failed: string[] = [];
  const queue = [...invites];
  await Promise.all(
    Array.from({ length: MAIL_PARALLEL }, async () => {
      for (let invite = queue.shift(); invite; invite = queue.shift()) {
        try {
          await sendMail({
            to: invite.email,
            subject: `Undangan kelas ${classroom.name}`,
            text: [
              `Anda diundang ke kelas ${classroom.name}, ${classroom.courseName}, ${classroom.semester}.`,
              "",
              `1. Masuk dengan alamat email ini: ${new URL("/masuk", options.appUrl)}`,
              `2. Bila diminta, isi kode kelas: ${classroom.joinCode}`,
            ].join("\n"),
          });
        } catch (error) {
          console.error("Undangan kelas gagal dikirim", error);
          failed.push(invite.email);
        }
      }
    }),
  );
  return { sent: invites.length - failed.length, failed };
}

export async function cancelClassInvite(db: Db, user: CurrentUser, classId: string, inviteId: string) {
  await getEditableClass(db, user, classId);
  const removed = await db.classInvite.deleteMany({ where: { id: inviteId, classId, acceptedAt: null } });
  if (removed.count === 0) throw new AccessError(409, "Undangan ini sudah diterima atau sudah dibatalkan.");
}

export const scheduleSchema = z.object({
  meetings: z.array(z.object({ id: idSchema, startsAt: optionalWibDate })).min(1).max(40),
});

/** Menyimpan tanggal pertemuan. Jadwal rilis yang belum lewat ikut bergeser. */
export async function saveSchedule(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof scheduleSchema>,
  now = new Date(),
) {
  await getEditableClass(db, user, classId);
  return db.$transaction(async (tx) => {
    await lockKey(tx, `jadwal:${classId}`);
    const meetings = await tx.meeting.findMany({ where: { classId }, orderBy: { number: "asc" } });
    const next = new Map(input.meetings.map((row) => [row.id, row.startsAt]));
    if (input.meetings.some((row) => !meetings.some((meeting) => meeting.id === row.id))) {
      throw new AccessError(404, "Pertemuan tidak ditemukan di kelas ini.");
    }
    const timeOf = (meeting: (typeof meetings)[number]) =>
      next.has(meeting.id) ? next.get(meeting.id)! : meeting.startsAt;

    let previous: { number: number; at: Date } | null = null;
    for (const meeting of meetings) {
      const at = timeOf(meeting);
      if (!at) continue;
      if (previous && at <= previous.at) {
        throw new AccessError(
          422,
          `Pertemuan ${meeting.number} harus berlangsung setelah pertemuan ${previous.number}.`,
        );
      }
      previous = { number: meeting.number, at };
    }

    let changed = 0;
    for (const meeting of meetings) {
      const startsAt = timeOf(meeting);
      if (startsAt?.getTime() === meeting.startsAt?.getTime()) continue;
      changed += 1;
      const pendingRelease = meeting.opensAt && meeting.opensAt > now;
      const opensAt =
        pendingRelease && startsAt && meeting.startsAt
          ? new Date(meeting.opensAt!.getTime() + startsAt.getTime() - meeting.startsAt.getTime())
          : meeting.opensAt;
      await tx.meeting.update({ where: { id: meeting.id }, data: { startsAt, opensAt } });
      // Tanggal baru berhak atas pengingat terjadwal yang baru.
      await tx.reminderJob.deleteMany({ where: { meetingId: meeting.id, origin: "SCHEDULED" } });
    }
    return changed;
  });
}

export const deadlinesSchema = z.object({
  stages: z.array(z.object({ id: idSchema, assessmentDueAt: optionalWibDate })).min(1).max(8),
});

export async function saveDeadlines(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof deadlinesSchema>,
) {
  await getEditableClass(db, user, classId);
  await db.$transaction(async (tx) => {
    for (const { id, assessmentDueAt } of input.stages) {
      const updated = await tx.stage.updateMany({ where: { id, classId }, data: { assessmentDueAt } });
      if (updated.count === 0) throw new AccessError(404, "Tahap tidak ditemukan di kelas ini.");
    }
  });
}
