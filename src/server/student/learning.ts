import { z } from "zod";
import {
  applyAttempt,
  canAnswerClosing,
  canAnswerSegment,
  canPlaySegment,
  evaluateReadiness,
  NO_ATTEMPT,
  type QuestionStatus,
} from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db, Tx } from "@/server/db";
import { loadUnitProgress, refreshUnitReadiness } from "@/server/readiness";
import { formatWib } from "@/lib/reminders";
import { getWritableClass } from "./classes";
import { nextUnitStep } from "./unit-step";
import { END_SLACK_SEC, plausiblePosition, readWatch, signWatch, WATCH_RATE } from "./watch-token";

export const startWatchSchema = z.object({ segmentId: z.string().min(1) });
export const reportWatchSchema = z.object({
  segmentId: z.string().min(1),
  token: z.string().min(1).max(1000),
  positionSec: z.number().min(0).max(86_400),
});
export const answerSchema = z.object({
  questionId: z.string().min(1),
  optionId: z.string().min(1),
  /** Nomor percobaan yang dilihat mahasiswa, agar klik ganda tidak menghabiskan jatah. */
  attemptNo: z.number().int().min(1).max(3),
});
export const forumSchema = z.object({
  unitId: z.string().min(1),
  body: z.string().trim().min(10, "Tulis pertanyaan sedikitnya 10 karakter.").max(1000),
});

/** Unit terbuka bila salah satu pertemuan yang memakainya sudah dibagikan Dosen. */
export function unitOpening(links: readonly { meeting: { opensAt: Date | null } }[], now: Date) {
  const times = links.flatMap((link) => (link.meeting.opensAt ? [link.meeting.opensAt.getTime()] : []));
  const opensAt = times.length > 0 ? new Date(Math.min(...times)) : null;
  return { opensAt, isOpen: opensAt !== null && opensAt <= now };
}

async function requireOpenUnit(db: Db | Tx, user: CurrentUser, where: { id?: string; video?: object }, now: Date) {
  const unit = await db.unit.findFirst({
    where: {
      ...where,
      class: { isDemoSandbox: user.isDemoSandbox, enrollments: { some: { userId: user.id, isActive: true } } },
    },
    include: { meetings: { include: { meeting: true } } },
  });
  if (!unit) throw new AccessError(404, "Materi tidak ditemukan.");
  await getWritableClass(db, user, unit.classId);
  const { isOpen, opensAt } = unitOpening(unit.meetings, now);
  if (!isOpen) {
    throw new AccessError(
      403,
      opensAt ? `Unit ini dibuka pada ${formatWib(opensAt)}.` : "Dosen belum membagikan unit ini.",
    );
  }
  return unit;
}

/** Semua perubahan belajar satu mahasiswa di satu unit dilayani bergiliran. */
const lockLearning = (tx: Tx, userId: string, unitId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`belajar:${userId}:${unitId}`}))`;

// ───────────────────────── Tontonan ─────────────────────────

async function loadSegment(tx: Tx, user: CurrentUser, segmentId: string, now: Date) {
  const unit = await requireOpenUnit(tx, user, { video: { segments: { some: { id: segmentId } } } }, now);
  await lockLearning(tx, user.id, unit.id);
  const segment = await tx.videoSegment.findUniqueOrThrow({
    where: { id: segmentId },
    include: { watches: { where: { userId: user.id } } },
  });
  const progress = await loadUnitProgress(tx, user.id, unit.id);
  if (!canPlaySegment(progress.segments, segment.order)) {
    throw new AccessError(409, "Selesaikan segmen dan soal sebelumnya terlebih dahulu.");
  }
  return {
    unit,
    segment,
    lengthSec: segment.endSec - segment.startSec,
    storedSec: segment.watches[0]?.maxWatchedSec ?? 0,
    isComplete: segment.watches[0]?.completedAt != null,
  };
}

/** Dipanggil tepat sebelum pemutaran. Titik awal selalu diambil dari database. */
export function startWatch(db: Db, user: CurrentUser, input: z.infer<typeof startWatchSchema>, now = new Date()) {
  return db.$transaction(async (tx) => {
    const { segment, storedSec, isComplete } = await loadSegment(tx, user, input.segmentId, now);
    return {
      token: signWatch({
        userId: user.id,
        segmentId: segment.id,
        positionSec: storedSec,
        issuedAt: now.getTime(),
      }),
      acceptedSec: storedSec,
      isComplete,
    };
  });
}

/**
 * Laporan berkala pemutar. Posisi yang diminta dipotong ke posisi yang masuk
 * akal menurut waktu nyata, sehingga segmen tidak dapat diselesaikan lebih cepat
 * daripada durasinya.
 */
export async function reportWatch(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof reportWatchSchema>,
  now = new Date(),
) {
  const claim = readWatch(input.token, user.id, input.segmentId);
  if (!claim) throw new AccessError(422, "Sesi putar tidak sah. Muat ulang halaman ini.");

  const result = await db.$transaction(async (tx) => {
    const { unit, segment, lengthSec, storedSec, isComplete } = await loadSegment(tx, user, input.segmentId, now);
    const reached = Math.min(input.positionSec, plausiblePosition(claim, now.getTime()), lengthSec);
    const accepted = Math.max(storedSec, Math.floor(reached));
    const neededSec = Math.max(1, lengthSec - END_SLACK_SEC);
    const completed = isComplete || accepted >= neededSec;

    if (accepted > storedSec || (completed && !isComplete)) {
      const data = { maxWatchedSec: accepted, ...(completed && !isComplete ? { completedAt: now } : {}) };
      await tx.segmentWatch.upsert({
        where: { userId_segmentId: { userId: user.id, segmentId: segment.id } },
        create: { userId: user.id, segmentId: segment.id, ...data },
        update: data,
      });
    }
    if (completed && !isComplete) await refreshUnitReadiness(tx, user.id, unit.id, now);

    // Pecahan detik tetap dibawa di token, agar pembulatan tidak merugikan pemutar yang jujur.
    const positionSec = Math.max(storedSec, reached);
    return {
      unitId: unit.id,
      acceptedSec: accepted,
      completed,
      /** Sisa waktu nyata sebelum segmen boleh dinyatakan selesai. */
      waitSec: completed ? 0 : Math.ceil((neededSec - positionSec) / WATCH_RATE),
      token: signWatch({ userId: user.id, segmentId: segment.id, positionSec, issuedAt: now.getTime() }),
    };
  });

  const { unitId, ...report } = result;
  return { ...report, view: report.completed ? await getUnitView(db, user, unitId, now) : null };
}

// ───────────────────────── Kuis ─────────────────────────

/** Jawaban dilayani bergiliran, sehingga dua permintaan bersamaan tidak melampaui tiga percobaan. */
export async function answerQuestion(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof answerSchema>,
  now = new Date(),
) {
  const outcome = await db.$transaction(async (tx) => {
    const unit = await requireOpenUnit(
      tx,
      user,
      { video: { questions: { some: { id: input.questionId } } } },
      now,
    );
    await lockLearning(tx, user.id, unit.id);
    const question = await tx.question.findUniqueOrThrow({
      where: { id: input.questionId },
      include: { segment: true, options: true, progress: { where: { userId: user.id } } },
    });
    const progress = await loadUnitProgress(tx, user.id, unit.id);
    const stored = question.progress[0];
    const state = stored ? { attempts: stored.attempts, status: stored.status } : NO_ATTEMPT;
    if (state.status !== "OPEN") throw new AccessError(409, "Soal ini sudah selesai. Muat ulang untuk melanjutkan.");

    const isAllowed = question.segment
      ? canAnswerSegment(progress.segments, question.segment.order)
      : canAnswerClosing(progress);
    if (!isAllowed) {
      throw new AccessError(
        409,
        question.segment
          ? "Putar segmen ini sampai selesai sebelum menjawab."
          : "Selesaikan semua segmen sebelum menjawab soal penutup.",
      );
    }
    if (input.attemptNo !== state.attempts + 1) {
      throw new AccessError(409, "Jawaban sebelumnya sudah tercatat. Muat ulang untuk melihat hasilnya.");
    }
    const option = question.options.find((item) => item.id === input.optionId);
    if (!option) throw new AccessError(422, "Pilihan jawaban tidak dikenal.");

    const next = applyAttempt(state, option.isCorrect);
    await tx.quizAttempt.create({
      data: {
        userId: user.id,
        questionId: question.id,
        optionId: option.id,
        attemptNo: next.attempts,
        isCorrect: option.isCorrect,
      },
    });
    const data = { attempts: next.attempts, status: next.status, resolvedAt: next.opensNext ? now : null };
    await tx.questionProgress.upsert({
      where: { userId_questionId: { userId: user.id, questionId: question.id } },
      create: { userId: user.id, questionId: question.id, ...data },
      update: data,
    });
    await refreshUnitReadiness(tx, user.id, unit.id, now);
    return {
      unitId: unit.id,
      isCorrect: option.isCorrect,
      feedback: option.feedback,
      status: next.status,
      attemptsLeft: next.attemptsLeft,
    };
  });
  const { unitId, ...answer } = outcome;
  return { ...answer, view: await getUnitView(db, user, unitId, now) };
}

// ───────────────────────── Bacaan dan forum ─────────────────────────

export async function markReadingRead(db: Db, user: CurrentUser, readingId: string, now = new Date()) {
  const reading = await db.reading.findUnique({ where: { id: readingId } });
  if (!reading) throw new AccessError(404, "Bacaan tidak ditemukan.");
  await db.$transaction(async (tx) => {
    const unit = await requireOpenUnit(tx, user, { id: reading.unitId }, now);
    await lockLearning(tx, user.id, unit.id);
    await tx.readingMark.createMany({ data: { userId: user.id, readingId, readAt: now }, skipDuplicates: true });
    await refreshUnitReadiness(tx, user.id, unit.id, now);
  });
  return getUnitView(db, user, reading.unitId, now);
}

/** Satu pertanyaan per mahasiswa per unit. Kiriman berikutnya mengganti isinya. */
export async function saveForumQuestion(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof forumSchema>,
  now = new Date(),
) {
  await db.$transaction(async (tx) => {
    const unit = await requireOpenUnit(tx, user, { id: input.unitId }, now);
    await lockLearning(tx, user.id, unit.id);
    const own = await tx.forumPost.findFirst({ where: { unitId: unit.id, authorId: user.id } });
    if (own) await tx.forumPost.update({ where: { id: own.id }, data: { body: input.body } });
    else {
      await tx.forumPost.create({
        data: { classId: unit.classId, unitId: unit.id, authorId: user.id, body: input.body, createdAt: now },
      });
    }
    await refreshUnitReadiness(tx, user.id, unit.id, now);
  });
  return getUnitView(db, user, input.unitId, now);
}

// ───────────────────────── Tampilan ─────────────────────────

export interface QuestionView {
  id: string;
  prompt: string;
  options: { id: string; label: string }[];
  status: QuestionStatus;
  attempts: number;
  /** Hanya umpan balik dari jawaban yang sudah dikirim mahasiswa ini. */
  answers: { optionId: string; label: string; isCorrect: boolean; feedback: string }[];
}

/**
 * Isi satu unit yang aman dikirim ke browser. Soal muncul setelah segmennya
 * selesai, kunci jawaban tidak pernah ikut, dan segmen terkunci hanya berisi judul.
 */
export async function getUnitView(db: Db, user: CurrentUser, unitId: string, now = new Date()) {
  const unit = await db.unit.findFirst({
    where: {
      id: unitId,
      class: { isDemoSandbox: user.isDemoSandbox, enrollments: { some: { userId: user.id, isActive: true } } },
    },
    include: {
      meetings: { include: { meeting: true }, orderBy: { meeting: { number: "asc" } } },
      readings: { orderBy: { id: "asc" }, include: { marks: { where: { userId: user.id } } } },
      video: {
        include: {
          segments: { orderBy: { order: "asc" }, include: { watches: { where: { userId: user.id } } } },
          questions: {
            include: {
              options: { orderBy: { order: "asc" } },
              progress: { where: { userId: user.id } },
              attempts: { where: { userId: user.id }, orderBy: { attemptNo: "asc" }, include: { option: true } },
            },
          },
        },
      },
    },
  });
  if (!unit) throw new AccessError(404, "Unit tidak ditemukan.");
  const { isOpen, opensAt } = unitOpening(unit.meetings, now);
  const progress = await loadUnitProgress(db, user.id, unit.id);
  const readiness = evaluateReadiness(progress);

  const toQuestion = (item: NonNullable<typeof unit.video>["questions"][number] | undefined): QuestionView | null =>
    item
      ? {
          id: item.id,
          prompt: item.prompt,
          options: item.options.map(({ id, label }) => ({ id, label })),
          status: item.progress[0]?.status ?? "OPEN",
          attempts: item.progress[0]?.attempts ?? 0,
          answers: item.attempts.map(({ option, isCorrect }) => ({
            optionId: option.id,
            label: option.label,
            isCorrect,
            feedback: option.feedback,
          })),
        }
      : null;

  const questions = unit.video?.questions ?? [];
  const segments = (unit.video?.segments ?? []).map((segment) => {
    const isPlayable = isOpen && canPlaySegment(progress.segments, segment.order);
    const isWatched = segment.watches[0]?.completedAt != null;
    return {
      id: segment.id,
      order: segment.order,
      title: segment.title,
      startSec: segment.startSec,
      endSec: segment.endSec,
      isPlayable,
      isWatched,
      watchedSec: segment.watches[0]?.maxWatchedSec ?? 0,
      status: progress.segments.find((item) => item.order === segment.order)!.question,
      transcript: isPlayable ? segment.transcript : [],
      question: isPlayable && isWatched ? toQuestion(questions.find((q) => q.segmentId === segment.id)) : null,
    };
  });
  const closing = questions.find((question) => question.kind === "CLOSING");
  const segmentsDone = segments.length > 0 && segments.every((item) => item.isWatched && item.status !== "OPEN");

  // Pertanyaan teman tampil setelah mahasiswa menulis pertanyaannya sendiri.
  const posts = progress.forumQuestionSent
    ? await db.forumPost.findMany({
        where: { unitId: unit.id },
        orderBy: { createdAt: "desc" },
        take: 30,
        include: { author: { select: { name: true } } },
      })
    : [];
  const own = await db.forumPost.findFirst({ where: { unitId: unit.id, authorId: user.id } });
  const due = unit.meetings.find((link) => link.isRequired)?.meeting ?? null;

  return {
    id: unit.id,
    number: unit.number,
    title: unit.title,
    description: unit.description,
    fieldTask: unit.fieldTask,
    isOpen,
    opensAt,
    meeting: due && { number: due.number, shortTitle: due.shortTitle, startsAt: due.startsAt },
    video:
      isOpen && unit.video
        ? { source: unit.video.source, url: unit.video.url, durationSec: unit.video.durationSec }
        : null,
    segments,
    closing: { status: progress.closing, question: segmentsDone ? toQuestion(closing) : null },
    readings: isOpen
      ? unit.readings.map((reading) => ({
          id: reading.id,
          title: reading.title,
          body: reading.body,
          discussionQuestion: reading.discussionQuestion,
          references: reading.references,
          isRead: reading.marks.length > 0,
        }))
      : [],
    ownPost: own?.body ?? null,
    classPosts: posts
      .filter((post) => post.authorId !== user.id)
      .map((post) => ({ id: post.id, author: post.author.name ?? "Mahasiswa", body: post.body })),
    readiness,
    step: nextUnitStep(progress),
  };
}
export type UnitView = Awaited<ReturnType<typeof getUnitView>>;
export type SegmentView = UnitView["segments"][number];

export async function getUnitByNumber(db: Db, user: CurrentUser, classId: string, number: number, now = new Date()) {
  const unit = await db.unit.findUnique({ where: { classId_number: { classId, number } } });
  if (!unit) throw new AccessError(404, "Unit tidak ditemukan.");
  return getUnitView(db, user, unit.id, now);
}

/** Daftar unit untuk halaman Belajar. */
export async function listUnits(db: Db, user: CurrentUser, classId: string, now = new Date()) {
  const units = await db.unit.findMany({
    where: { classId, class: { isDemoSandbox: user.isDemoSandbox, enrollments: { some: { userId: user.id, isActive: true } } } },
    orderBy: { number: "asc" },
    include: { meetings: { include: { meeting: true } }, video: true },
  });
  return Promise.all(
    units.map(async (unit) => {
      const progress = await loadUnitProgress(db, user.id, unit.id);
      const readiness = evaluateReadiness(progress);
      const due = unit.meetings.find((link) => link.isRequired)?.meeting ?? null;
      const parts = [
        ...progress.segments.flatMap((item) => [item.watched, item.question !== "OPEN"]),
        progress.closing !== "OPEN",
        progress.readingsDone,
        progress.forumQuestionSent,
      ];
      return {
        id: unit.id,
        number: unit.number,
        title: unit.title,
        durationSec: unit.video?.durationSec ?? 0,
        ...unitOpening(unit.meetings, now),
        meeting: due && { number: due.number, startsAt: due.startsAt },
        doneParts: parts.filter(Boolean).length,
        totalParts: parts.length,
        isReady: readiness.isReady,
        needsReinforcement: readiness.needsReinforcement,
        label: readiness.label,
        step: nextUnitStep(progress),
      };
    }),
  );
}
export type UnitListItem = Awaited<ReturnType<typeof listUnits>>[number];
