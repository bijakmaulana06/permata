import { z } from "zod";
import {
  evaluateReadiness,
  OPENING_PLAN_MINUTES,
  recommendOpeningQuestions,
  type QuestionStats,
  type ReadinessRequirement,
} from "@/lib/pedagogy-rules";
import { formatWib } from "@/lib/reminders";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import { getEditableClass, idSchema, listActiveStudents, lockKey } from "./scope";

const MINUTE = 60_000;
/** Jeda antarpengingat Dosen untuk pertemuan yang sama. */
export const REMINDER_COOLDOWN_MS = 10 * MINUTE;
const REQUIREMENTS: ReadinessRequirement[] = ["VIDEO", "QUIZ", "READING", "FORUM"];

/** Pertemuan berikutnya atau yang sedang berlangsung; setelah semester usai, yang terakhir. */
export function pickCurrentMeeting<T extends { startsAt: Date | null; durationMin: number }>(
  meetings: readonly T[],
  now: Date,
): T | undefined {
  return (
    meetings.find((m) => m.startsAt && m.startsAt.getTime() + m.durationMin * MINUTE > now.getTime()) ??
    meetings.findLast((m) => m.startsAt) ??
    meetings[0]
  );
}

/** Status Siap satu kelas untuk beberapa unit, dibaca sekali jalan. */
async function loadClassReadiness(db: Db | Tx, unitIds: readonly string[], userIds: readonly string[]) {
  const inUsers = { userId: { in: [...userIds] } };
  const units = await db.unit.findMany({
    where: { id: { in: [...unitIds] } },
    orderBy: { number: "asc" },
    include: {
      video: {
        include: {
          segments: {
            orderBy: { order: "asc" },
            include: {
              watches: { where: { ...inUsers, completedAt: { not: null } }, select: { userId: true } },
              question: { include: { progress: { where: inUsers, select: { userId: true, status: true } } } },
            },
          },
          questions: {
            where: { kind: "CLOSING" },
            include: { progress: { where: inUsers, select: { userId: true, status: true } } },
          },
        },
      },
      readings: { include: { marks: { where: inUsers, select: { userId: true } } } },
      forumPosts: { where: { authorId: { in: [...userIds] } }, select: { authorId: true } },
    },
  });

  return units.map((unit) => {
    const segments = (unit.video?.segments ?? []).map((segment) => ({
      order: segment.order,
      watched: new Set(segment.watches.map((row) => row.userId)),
      status: new Map(segment.question?.progress.map((row) => [row.userId, row.status])),
    }));
    const closing = new Map(unit.video?.questions[0]?.progress.map((row) => [row.userId, row.status]));
    const marks = unit.readings.map((reading) => new Set(reading.marks.map((row) => row.userId)));
    const askers = new Set(unit.forumPosts.map((post) => post.authorId));
    return {
      number: unit.number,
      of: (userId: string) =>
        evaluateReadiness({
          segments: segments.map((segment) => ({
            order: segment.order,
            watched: segment.watched.has(userId),
            question: segment.status.get(userId) ?? "OPEN",
          })),
          closing: closing.get(userId) ?? "OPEN",
          readingsDone: marks.length > 0 && marks.every((set) => set.has(userId)),
          forumQuestionSent: askers.has(userId),
        }),
    };
  });
}

export interface StudentReadiness {
  id: string;
  name: string;
  teamName: string | null;
  isReady: boolean;
  missing: ReadinessRequirement[];
  /** "Segmen 2", "Soal Penutup"; diberi nomor unit bila pertemuan memakai lebih dari satu unit. */
  reinforcement: string[];
}

export async function getClassReadiness(
  db: Db | Tx,
  classId: string,
  unitIds: readonly string[],
): Promise<(StudentReadiness & { reminderChoice: string })[]> {
  const students = await listActiveStudents(db, classId);
  const units = await loadClassReadiness(
    db,
    unitIds,
    students.map((student) => student.id),
  );
  return students.map((student) => {
    const states = units.map((unit) => ({ number: unit.number, state: unit.of(student.id) }));
    const missing = REQUIREMENTS.filter((item) => states.some(({ state }) => state.missing.includes(item)));
    return {
      id: student.id,
      name: student.name,
      teamName: student.team?.name ?? null,
      reminderChoice: student.reminderChoice,
      isReady: missing.length === 0,
      missing,
      reinforcement: states.flatMap(({ number, state }) => {
        const prefix = units.length > 1 ? `Unit ${number} ` : "";
        const topics = state.reinforcementSegments.map((order) => `${prefix}Segmen ${order}`);
        return state.closingNeedsGuidance ? [...topics, `${prefix}Soal Penutup`] : topics;
      }),
    };
  });
}

/** Statistik setiap soal aktif pada unit pertemuan, hanya dari mahasiswa aktif. */
async function loadQuestionStats(db: Db, unitIds: readonly string[], userIds: readonly string[]) {
  const inUsers = { userId: { in: [...userIds] } };
  const videos = await db.unitVideo.findMany({
    where: { unitId: { in: [...unitIds] } },
    orderBy: { unit: { number: "asc" } },
    include: {
      unit: { select: { number: true } },
      segments: { orderBy: { order: "asc" } },
      questions: {
        include: {
          attempts: { where: { ...inUsers, attemptNo: 1 }, select: { isCorrect: true } },
          _count: { select: { progress: { where: { ...inUsers, status: "NEEDS_GUIDANCE" } } } },
        },
      },
    },
  });
  return videos.flatMap((video) => {
    const row = (question: (typeof video.questions)[number] | undefined, place: string) =>
      question
        ? [
            {
              questionId: question.id,
              prompt: question.prompt,
              place: unitIds.length > 1 ? `Unit ${video.unit.number}, ${place}` : place,
              answered: question.attempts.length,
              failedAllAttempts: question._count.progress,
              wrongFirstAttempt: question.attempts.filter((attempt) => !attempt.isCorrect).length,
            },
          ]
        : [];
    return [
      ...video.segments.flatMap((segment) =>
        row(
          video.questions.find((question) => question.segmentId === segment.id),
          `Segmen ${segment.order}: ${segment.title}`,
        ),
      ),
      ...row(
        video.questions.find((question) => question.kind === "CLOSING"),
        "Soal penutup",
      ),
    ];
  }) satisfies (QuestionStats & { place: string })[];
}

export async function getReadinessBoard(
  db: Db,
  user: CurrentUser,
  classId: string,
  options: { meetingNumber?: number; now?: Date } = {},
) {
  const now = options.now ?? new Date();
  const classroom = await getStaffClass(db, user, classId);
  const meetings = await db.meeting.findMany({
    where: { classId },
    orderBy: { number: "asc" },
    include: { units: { include: { unit: { select: { id: true, number: true, title: true } } } } },
  });
  const meeting = meetings.find((m) => m.number === options.meetingNumber) ?? pickCurrentMeeting(meetings, now);
  if (!meeting) throw new AccessError(404, "Kelas ini belum memiliki pertemuan.");

  const units = meeting.units.toSorted((a, b) => a.unit.number - b.unit.number);
  const required = units.filter((link) => link.isRequired).map((link) => link.unit);
  const requiredIds = required.map((unit) => unit.id);
  // Pertemuan tanpa unit wajib tetap dapat membahas soal dari unit ulasannya.
  const discussed = required.length > 0 ? required : units.map((link) => link.unit);
  const discussedIds = discussed.map((unit) => unit.id);

  const students = await getClassReadiness(db, classId, requiredIds);
  const studentIds = students.map((student) => student.id);
  const [questions, forumPosts, plan, agenda, lastReminders, heldWorks] = await Promise.all([
    loadQuestionStats(db, discussedIds, studentIds),
    db.forumPost.findMany({
      where: { classId, unitId: { in: discussedIds } },
      orderBy: { createdAt: "desc" },
      take: 60,
      include: { author: { select: { name: true } } },
    }),
    db.openingPlanItem.findMany({
      where: { meetingId: meeting.id },
      orderBy: { order: "asc" },
      include: { question: { select: { prompt: true } }, forumPost: { select: { body: true } } },
    }),
    db.agendaItem.findMany({ where: { meetingId: meeting.id }, orderBy: { order: "asc" } }),
    db.reminderJob.findMany({
      where: { meetingId: meeting.id, origin: "LECTURER" },
      orderBy: { scheduledFor: "desc" },
      select: { dedupeKey: true, status: true, sentAt: true },
    }),
    db.teamStageWork.findMany({
      where: {
        team: { classId, members: { some: { leftAt: null } } },
        status: { in: ["REVISION_REQUESTED", "EMERGENCY_REVISION"] },
      },
      orderBy: [{ stage: { number: "asc" } }, { team: { number: "asc" } }],
      include: {
        team: { select: { name: true } },
        stage: { select: { number: true, name: true } },
        evaluations: { orderBy: { round: "desc" }, take: 1 },
      },
    }),
  ]);

  const recommended = new Set(recommendOpeningQuestions(questions).map((item) => item.questionId));
  const batch = lastReminders[0] && reminderBatch(lastReminders[0].dedupeKey);
  const lastBatch = lastReminders.filter((job) => reminderBatch(job.dedupeKey) === batch);

  return {
    classroom,
    now,
    meetings: meetings.map(({ id, number, shortTitle, startsAt }) => ({ id, number, shortTitle, startsAt })),
    meeting: {
      id: meeting.id,
      number: meeting.number,
      title: meeting.title,
      startsAt: meeting.startsAt,
      opensAt: meeting.opensAt,
      durationMin: meeting.durationMin,
    },
    requiredUnits: required,
    students: students.map(({ reminderChoice, ...student }) => ({ ...student, emailOff: reminderChoice === "OFF" })),
    completion: Object.fromEntries(
      REQUIREMENTS.map((item) => [item, students.filter((student) => !student.missing.includes(item)).length]),
    ) as Record<ReadinessRequirement, number>,
    questions: questions.map((question) => ({ ...question, recommended: recommended.has(question.questionId) })),
    forumPosts: forumPosts.map((post) => ({
      id: post.id,
      body: post.body,
      author: post.author.name ?? "Mahasiswa",
    })),
    plan: plan.map((item) => ({
      kind: item.questionId ? ("QUESTION" as const) : ("FORUM" as const),
      id: (item.questionId ?? item.forumPostId)!,
      text: item.question?.prompt ?? item.forumPost?.body ?? "",
      minutes: item.minutes,
    })),
    agenda: agenda.map(({ title, description, minutes }) => ({ title, description, minutes })),
    lastReminder: batch
      ? {
          at: new Date(Number(batch)),
          total: lastBatch.length,
          sent: lastBatch.filter((job) => job.status === "SENT").length,
          failed: lastBatch.filter((job) => job.status === "FAILED").length,
        }
      : null,
    heldTeams: heldWorks.map((work) => ({
      workId: work.id,
      teamName: work.team.name,
      stageNumber: work.stage.number,
      stageName: work.stage.name,
      emergency: work.status === "EMERGENCY_REVISION",
      percent: work.evaluations[0]?.percent ?? null,
      hasScoreOne: work.evaluations[0]?.hasScoreOne ?? false,
    })),
  };
}

const reminderBatch = (dedupeKey: string) => dedupeKey.split(":")[2];

export const reminderSchema = z.object({
  meetingId: idSchema,
  message: z.string().trim().min(10).max(1000),
});

/**
 * Mengantre pengingat bagi mahasiswa yang belum Siap. Pengiriman email dan
 * notifikasi dikerjakan `runReminders`, sama seperti pengingat terjadwal.
 * Mahasiswa yang mematikan pengingat hanya menerima notifikasi di aplikasi.
 */
export async function queueLecturerReminder(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof reminderSchema>,
  now = new Date(),
): Promise<{ queued: number; inAppOnly: number }> {
  await getEditableClass(db, user, classId);
  return db.$transaction(async (tx) => {
    // Klik ganda dan dua Dosen yang menekan bersamaan dilayani bergiliran.
    await lockKey(tx, `pengingat:${input.meetingId}`);
    const meeting = await tx.meeting.findFirst({
      where: { id: input.meetingId, classId },
      include: { units: { where: { isRequired: true } } },
    });
    if (!meeting) throw new AccessError(404, "Pertemuan tidak ditemukan di kelas ini.");
    if (meeting.startsAt && meeting.startsAt <= now) {
      throw new AccessError(409, "Kelas ini sudah dimulai, jadi pengingat tidak dikirim lagi.");
    }
    if (!meeting.opensAt || meeting.opensAt > now) {
      throw new AccessError(409, "Materi pertemuan ini belum dibuka. Atur jadwal rilisnya di Susun materi.");
    }
    const latest = await tx.reminderJob.findFirst({
      where: { meetingId: meeting.id, origin: "LECTURER" },
      orderBy: { dedupeKey: "desc" },
      select: { dedupeKey: true },
    });
    const latestAt = latest ? Number(reminderBatch(latest.dedupeKey)) : 0;
    if (now.getTime() - latestAt < REMINDER_COOLDOWN_MS) {
      const retry = new Date(latestAt + REMINDER_COOLDOWN_MS);
      throw new AccessError(
        409,
        `Pengingat baru saja dikirim. Anda dapat mengirim lagi setelah ${formatWib(retry).split(" pukul ")[1]}.`,
      );
    }

    const waiting = (
      await getClassReadiness(
        tx,
        classId,
        meeting.units.map((link) => link.unitId),
      )
    ).filter((student) => !student.isReady);
    if (waiting.length === 0) throw new AccessError(409, "Semua mahasiswa sudah siap. Tidak ada yang perlu diingatkan.");

    const quiet = waiting.filter((student) => student.reminderChoice === "OFF");
    await tx.reminderJob.createMany({
      data: waiting.map((student) => ({
        userId: student.id,
        meetingId: meeting.id,
        origin: "LECTURER" as const,
        dedupeKey: `lecturer:${meeting.id}:${now.getTime()}:${student.id}`,
        scheduledFor: now,
        message: input.message,
        ...(student.reminderChoice === "OFF" ? { status: "SENT" as const, sentAt: now } : {}),
      })),
    });
    await tx.notification.createMany({
      data: quiet.map((student) => ({
        userId: student.id,
        title: `Persiapan pertemuan ${meeting.number}: ${meeting.shortTitle}`,
        body: input.message,
        href: "/mahasiswa",
      })),
    });
    return { queued: waiting.length - quiet.length, inAppOnly: quiet.length };
  });
}

export const openingPlanSchema = z.object({
  meetingId: idSchema,
  items: z
    .array(
      z.object({
        kind: z.enum(["QUESTION", "FORUM"]),
        id: idSchema,
        minutes: z.number().int().min(1).max(OPENING_PLAN_MINUTES),
      }),
    )
    .max(OPENING_PLAN_MINUTES),
});

export async function saveOpeningPlan(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof openingPlanSchema>,
) {
  await getEditableClass(db, user, classId);
  const total = input.items.reduce((sum, item) => sum + item.minutes, 0);
  if (total > OPENING_PLAN_MINUTES) {
    throw new AccessError(422, `Rencana pembuka ${total} menit. Paling lama ${OPENING_PLAN_MINUTES} menit.`);
  }
  if (new Set(input.items.map((item) => `${item.kind}:${item.id}`)).size !== input.items.length) {
    throw new AccessError(422, "Bahan yang sama tercantum dua kali.");
  }
  await db.$transaction(async (tx) => {
    await lockMeeting(tx, classId, input.meetingId);
    const idsOf = (kind: "QUESTION" | "FORUM") => input.items.filter((i) => i.kind === kind).map((i) => i.id);
    const [questions, posts] = [idsOf("QUESTION"), idsOf("FORUM")];
    const questionCount = await tx.question.count({ where: { id: { in: questions }, video: { unit: { classId } } } });
    const postCount = await tx.forumPost.count({ where: { id: { in: posts }, classId } });
    if (questionCount !== questions.length || postCount !== posts.length) {
      throw new AccessError(404, "Sebagian bahan sudah tidak tersedia. Muat ulang halaman ini.");
    }
    await tx.openingPlanItem.deleteMany({ where: { meetingId: input.meetingId } });
    await tx.openingPlanItem.createMany({
      data: input.items.map((item, i) => ({
        meetingId: input.meetingId,
        order: i + 1,
        minutes: item.minutes,
        questionId: item.kind === "QUESTION" ? item.id : null,
        forumPostId: item.kind === "FORUM" ? item.id : null,
      })),
    });
  });
  return total;
}

export const agendaSchema = z.object({
  meetingId: idSchema,
  items: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        description: z.string().trim().max(400),
        minutes: z.number().int().min(1).max(300),
      }),
    )
    .min(1)
    .max(12),
});

export async function saveAgenda(db: Db, user: CurrentUser, classId: string, input: z.infer<typeof agendaSchema>) {
  await getEditableClass(db, user, classId);
  await db.$transaction(async (tx) => {
    const meeting = await lockMeeting(tx, classId, input.meetingId);
    const total = input.items.reduce((sum, item) => sum + item.minutes, 0);
    if (total !== meeting.durationMin) {
      throw new AccessError(422, `Jumlah alur ${total} menit, seharusnya ${meeting.durationMin} menit.`);
    }
    await tx.agendaItem.deleteMany({ where: { meetingId: meeting.id } });
    await tx.agendaItem.createMany({
      data: input.items.map((item, i) => ({ ...item, meetingId: meeting.id, order: i + 1 })),
    });
  });
}

async function lockMeeting(tx: Tx, classId: string, meetingId: string) {
  await tx.$executeRaw`SELECT 1 FROM "Meeting" WHERE id = ${meetingId} FOR UPDATE`;
  const meeting = await tx.meeting.findFirst({ where: { id: meetingId, classId } });
  if (!meeting) throw new AccessError(404, "Pertemuan tidak ditemukan di kelas ini.");
  return meeting;
}
