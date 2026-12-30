import { createHash } from "node:crypto";
import { z } from "zod";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import { refreshUnitReadiness } from "@/server/readiness";
import {
  carryWatch,
  emptyQuestion,
  findDraftIssues,
  ISSUE_LABEL,
  isQuestionBlank,
  materialDraftSchema,
  normalizeVideoUrl,
  type MaterialDraftInput,
  type QuestionDraft,
} from "./material-draft";
import { fromWibInput } from "./format";
import { getEditableClass, idSchema, lockKey, LONG_TX } from "./scope";

const DAY = 86_400_000;

const questionInclude = { options: { orderBy: { order: "asc" } } } as const;
const unitInclude = {
  video: {
    include: {
      segments: { orderBy: { order: "asc" }, include: { question: { include: questionInclude } } },
      questions: { where: { kind: "CLOSING" }, include: questionInclude },
    },
  },
  readings: { orderBy: { id: "asc" } },
  meetings: {
    include: { meeting: { select: { id: true, number: true, shortTitle: true, opensAt: true, startsAt: true } } },
  },
} as const;

async function loadUnit(db: Db | Tx, classId: string, unitId: string) {
  const unit = await db.unit.findFirst({ where: { id: unitId, classId }, include: unitInclude });
  if (!unit?.video) throw new AccessError(404, "Unit tidak ditemukan di kelas ini.");
  return { ...unit, video: unit.video };
}
type LoadedUnit = Awaited<ReturnType<typeof loadUnit>>;

type StoredQuestion = LoadedUnit["video"]["questions"][number];

const toQuestionDraft = (question: StoredQuestion | null | undefined): QuestionDraft =>
  question
    ? {
        id: question.id,
        prompt: question.prompt,
        options: question.options.map(({ id, label, isCorrect, feedback }) => ({ id, label, isCorrect, feedback })),
      }
    : emptyQuestion();

function toDraft(unit: LoadedUnit): MaterialDraftInput {
  const { video } = unit;
  return {
    title: unit.title,
    description: unit.description,
    fieldTask: unit.fieldTask,
    source: video.source,
    url: video.url ?? "",
    durationSec: video.durationSec,
    maxSegmentSec: video.maxSegmentSec,
    segments: video.segments.map((segment) => ({
      id: segment.id,
      title: segment.title,
      startSec: segment.startSec,
      endSec: segment.endSec,
      transcript: segment.transcript,
      question: toQuestionDraft(segment.question),
    })),
    closing: toQuestionDraft(video.questions[0]),
    readings: unit.readings.map((reading) => ({
      id: reading.id,
      title: reading.title,
      body: reading.body,
      discussionQuestion: reading.discussionQuestion ?? "",
      references: reading.references ?? "",
    })),
  };
}

/** Sidik isi unit. Berubah bila Dosen lain menyimpan lebih dulu. */
const versionOf = (draft: MaterialDraftInput) => createHash("sha256").update(JSON.stringify(draft)).digest("hex");

export async function listMaterials(db: Db, user: CurrentUser, classId: string) {
  const classroom = await getStaffClass(db, user, classId);
  const [meetings, units] = await Promise.all([
    db.meeting.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: { stage: { select: { number: true, name: true } }, units: true },
    }),
    db.unit.findMany({ where: { classId }, orderBy: { number: "asc" }, include: unitInclude }),
  ]);
  const summaries = new Map(
    units.map((unit) => [
      unit.id,
      {
        id: unit.id,
        number: unit.number,
        title: unit.title,
        issues: unit.video ? findDraftIssues(toDraft({ ...unit, video: unit.video })) : [],
      },
    ]),
  );
  return {
    classroom,
    meetings: meetings.map((meeting) => ({
      id: meeting.id,
      number: meeting.number,
      title: meeting.title,
      stage: meeting.stage,
      startsAt: meeting.startsAt,
      opensAt: meeting.opensAt,
      units: meeting.units
        .map((link) => ({ ...summaries.get(link.unitId)!, isRequired: link.isRequired }))
        .sort((a, b) => a.number - b.number),
    })),
  };
}

export async function getMeetingMaterial(
  db: Db,
  user: CurrentUser,
  classId: string,
  meetingNumber: number,
  unitId?: string,
) {
  const classroom = await getStaffClass(db, user, classId);
  const meeting = await db.meeting.findUnique({
    where: { classId_number: { classId, number: meetingNumber } },
    include: { units: { include: { unit: { select: { id: true, number: true, title: true } } } } },
  });
  if (!meeting) throw new AccessError(404, "Pertemuan tidak ditemukan di kelas ini.");
  const allUnits = await db.unit.findMany({
    where: { classId },
    orderBy: { number: "asc" },
    select: { id: true, number: true, title: true },
  });
  const links = meeting.units
    .map((link) => ({ ...link.unit, isRequired: link.isRequired }))
    .sort((a, b) => Number(b.isRequired) - Number(a.isRequired) || a.number - b.number);
  const selected = links.find((link) => link.id === unitId) ?? links[0];
  const unit = selected ? await loadUnit(db, classId, selected.id) : null;
  const draft = unit && toDraft(unit);
  const { units: _links, ...meetingFields } = meeting;
  void _links;
  return {
    classroom,
    meeting: meetingFields,
    links,
    allUnits,
    unit: unit &&
      draft && {
        id: unit.id,
        number: unit.number,
        draft,
        version: versionOf(draft),
        learnerCount: await countLearners(db, unit.id),
        sharedWith: unit.meetings.map((link) => link.meeting.number).sort((a, b) => a - b),
        isLocked: isScheduled(unit),
      },
    releaseIssues: await findReleaseIssues(db, classId, meeting.id),
  };
}

const isScheduled = (unit: LoadedUnit) =>
  unit.meetings.some((link) => link.isRequired && link.meeting.opensAt !== null);

/** Mahasiswa yang sudah menonton atau menjawab sesuatu di unit ini. */
async function learnerIds(db: Db | Tx, unitId: string): Promise<string[]> {
  // Berurutan: di dalam transaksi hanya ada satu koneksi.
  const only = { select: { userId: true }, distinct: "userId" } as const;
  const watches = await db.segmentWatch.findMany({ where: { segment: { video: { unitId } } }, ...only });
  const progress = await db.questionProgress.findMany({ where: { question: { video: { unitId } } }, ...only });
  const marks = await db.readingMark.findMany({ where: { reading: { unitId } }, ...only });
  const readiness = await db.unitReadiness.findMany({ where: { unitId }, select: { userId: true } });
  return [...new Set([...watches, ...progress, ...marks, ...readiness].map((row) => row.userId))];
}
const countLearners = async (db: Db, unitId: string) => (await learnerIds(db, unitId)).length;

export interface MaterialImpact {
  learners: number;
  /** Mahasiswa yang tadinya Siap dan menjadi Belum Siap karena ada bagian baru. */
  noLongerReady: string[];
  newQuestions: number;
  retiredQuestions: number;
}
export type SaveMaterialResult = { saved: true; impact: MaterialImpact } | { saved: false; impact: MaterialImpact };

export const saveMaterialSchema = z.object({
  unitId: idSchema,
  version: z.string().length(64),
  draft: materialDraftSchema,
  confirmed: z.boolean(),
});

/** Membatalkan transaksi setelah dampaknya dihitung. */
class NeedsConfirmation extends Error {
  constructor(readonly impact: MaterialImpact) {
    super("Perubahan materi perlu dikonfirmasi.");
  }
}

/**
 * Menyimpan materi satu unit. Aturan bagi mahasiswa yang sudah belajar:
 * - tontonan dipindahkan menurut waktu video, sehingga membagi, menggabung,
 *   atau menggeser batas tidak menghapus bagian yang sudah ditonton;
 * - jawaban tetap melekat pada soalnya. Soal yang tersisih saat penggabungan
 *   dilepas dari segmen, bukan dihapus, agar riwayat percobaannya utuh;
 * - soal, bacaan, atau bagian video yang benar-benar baru wajib diselesaikan.
 *   Bila itu membuat mahasiswa kembali Belum Siap, Dosen diminta mengonfirmasi.
 */
export async function saveMaterial(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof saveMaterialSchema>,
  now = new Date(),
): Promise<SaveMaterialResult> {
  await getEditableClass(db, user, classId);
  const { draft } = input;
  assertDraftShape(draft);
  try {
    const impact = await db.$transaction(async (tx) => {
      // Baris segmen dikunci: tontonan baru menunggu sampai susunan baru tersimpan.
      await tx.$executeRaw`SELECT 1 FROM "UnitVideo" WHERE "unitId" = ${input.unitId} FOR UPDATE`;
      await tx.$executeRaw`SELECT 1 FROM "VideoSegment" s JOIN "UnitVideo" v ON v.id = s."videoId"
        WHERE v."unitId" = ${input.unitId} ORDER BY s.id FOR UPDATE OF s`;
      await tx.$executeRaw`SELECT 1 FROM "Question" q JOIN "UnitVideo" v ON v.id = q."videoId"
        WHERE v."unitId" = ${input.unitId} ORDER BY q.id FOR UPDATE OF q`;
      const unit = await loadUnit(tx, classId, input.unitId);
      if (versionOf(toDraft(unit)) !== input.version) {
        throw new AccessError(409, "Materi ini baru saja disimpan dari layar lain. Muat ulang sebelum mengubahnya.");
      }
      const issues = findDraftIssues(draft);
      if (issues.length > 0 && isScheduled(unit)) {
        throw new AccessError(
          409,
          `Materi ini sudah dijadwalkan untuk mahasiswa. Lengkapi dulu: ${issues.map((i) => ISSUE_LABEL[i].toLowerCase()).join("; ")}. Atau tarik jadwal rilisnya.`,
        );
      }
      const result = await applyDraft(tx, unit, draft, now);
      if (!input.confirmed && result.noLongerReady.length > 0) throw new NeedsConfirmation(result);
      return result;
    }, LONG_TX);
    return { saved: true, impact };
  } catch (error) {
    if (error instanceof NeedsConfirmation) return { saved: false, impact: error.impact };
    throw error;
  }
}

function assertDraftShape(draft: MaterialDraftInput) {
  draft.segments.forEach((segment, i) => {
    if (segment.endSec <= segment.startSec || segment.startSec < (draft.segments[i - 1]?.endSec ?? 0)) {
      throw new AccessError(422, `Waktu segmen ${i + 1} tidak sah. Periksa awal dan akhirnya.`);
    }
  });
  const ids = [
    ...draft.segments.map((segment) => segment.id),
    ...draft.readings.map((reading) => reading.id),
    ...[...draft.segments.map((segment) => segment.question), draft.closing].flatMap((question) => [
      question.id,
      ...question.options.map((option) => option.id),
    ]),
  ].filter((id) => id !== null);
  if (new Set(ids).size !== ids.length) throw new AccessError(422, "Susunan materi memuat bagian ganda. Muat ulang halaman.");
  if (draft.source !== "CAPTION_BOARD" && draft.url && !normalizeVideoUrl(draft.source, draft.url)) {
    throw new AccessError(
      422,
      {
        YOUTUBE: "Tautan YouTube tidak dikenali. Contoh: https://youtu.be/ diikuti 11 karakter.",
        HLS: "Alamat HLS harus memakai https dan berakhiran .m3u8.",
        MP4: "Alamat video harus memakai https.",
      }[draft.source],
    );
  }
}

async function applyDraft(tx: Tx, unit: LoadedUnit, draft: MaterialDraftInput, now: Date): Promise<MaterialImpact> {
  const { video } = unit;
  const knownSegments = new Map(video.segments.map((segment) => [segment.id, segment]));
  const knownQuestions = new Map(
    [...video.segments.flatMap((segment) => segment.question ?? []), ...video.questions].map((q) => [q.id, q]),
  );
  const knownReadings = new Set(unit.readings.map((reading) => reading.id));
  const foreign =
    draft.segments.some((segment) => segment.id && !knownSegments.has(segment.id)) ||
    draft.readings.some((reading) => reading.id && !knownReadings.has(reading.id)) ||
    [...draft.segments.map((segment) => segment.question), draft.closing].some(
      (question) =>
        (question.id && !knownQuestions.has(question.id)) ||
        question.options.some(
          (option) => option.id && !knownQuestions.get(question.id ?? "")?.options.some((o) => o.id === option.id),
        ),
    );
  if (foreign) throw new AccessError(409, "Sebagian materi tidak lagi tersedia. Muat ulang halaman ini.");
  if (draft.closing.id !== (video.questions[0]?.id ?? null)) {
    throw new AccessError(409, "Soal penutup tidak cocok. Muat ulang halaman ini.");
  }

  const learners = await learnerIds(tx, unit.id);
  const readyBefore = new Set(
    (await tx.unitReadiness.findMany({ where: { unitId: unit.id, isReady: true }, select: { userId: true } })).map(
      (row) => row.userId,
    ),
  );

  await tx.unit.update({
    where: { id: unit.id },
    data: { title: draft.title, description: draft.description, fieldTask: draft.fieldTask },
  });
  await tx.unitVideo.update({
    where: { id: video.id },
    data: {
      source: draft.source,
      url: normalizeVideoUrl(draft.source, draft.url),
      durationSec: draft.durationSec,
      maxSegmentSec: draft.maxSegmentSec,
    },
  });

  const timelineChanged =
    draft.segments.length !== video.segments.length ||
    draft.segments.some((segment, i) => {
      const old = video.segments[i];
      return segment.id !== old.id || segment.startSec !== old.startSec || segment.endSec !== old.endSec;
    });
  const ranges = timelineChanged ? await loadWatchedRanges(tx, video.id) : null;

  // Lepaskan semua soal lama dulu, supaya soal dapat berpindah segmen tanpa
  // melanggar satu soal per segmen dan tanpa ikut terhapus bersama segmennya.
  await tx.question.updateMany({ where: { videoId: video.id, kind: "SEGMENT" }, data: { segmentId: null } });
  const keptSegments = draft.segments.flatMap((segment) => segment.id ?? []);
  await tx.videoSegment.deleteMany({ where: { videoId: video.id, id: { notIn: keptSegments } } });
  // Nomor sementara negatif menjaga (videoId, order) tetap unik di setiap langkah.
  await tx.$executeRaw`UPDATE "VideoSegment" SET "order" = -"order" WHERE "videoId" = ${video.id}`;

  let newQuestions = 0;
  const segmentIds: string[] = [];
  for (const [i, segment] of draft.segments.entries()) {
    const data = {
      order: i + 1,
      title: segment.title,
      startSec: segment.startSec,
      endSec: segment.endSec,
      transcript: segment.transcript,
    };
    const { id: segmentId } = segment.id
      ? await tx.videoSegment.update({ where: { id: segment.id }, data })
      : await tx.videoSegment.create({ data: { ...data, videoId: video.id } });
    segmentIds.push(segmentId);
    if (await writeQuestion(tx, video.id, segment.question, segmentId)) newQuestions += 1;
  }
  if (await writeQuestion(tx, video.id, draft.closing, null)) newQuestions += 1;

  if (ranges) {
    await tx.segmentWatch.deleteMany({ where: { segment: { videoId: video.id } } });
    await tx.segmentWatch.createMany({
      data: [...ranges].flatMap(([userId, own]) =>
        draft.segments.flatMap((segment, i) => {
          const watch = carryWatch(own, segment, now);
          return watch.maxWatchedSec > 0 ? [{ userId, segmentId: segmentIds[i], ...watch }] : [];
        }),
      ),
    });
  }

  // Soal lepas yang pernah dijawab disimpan sebagai riwayat; sisanya dibuang.
  const orphan = { videoId: video.id, kind: "SEGMENT" as const, segmentId: null };
  await tx.question.deleteMany({ where: { ...orphan, attempts: { none: {} }, progress: { none: {} } } });
  const stillUsed = new Set(draft.segments.flatMap((segment) => segment.question.id ?? []));
  const retired = await tx.question.findMany({ where: orphan, select: { id: true } });
  const retiredNow = retired.filter(({ id }) => knownQuestions.has(id) && !stillUsed.has(id)).length;
  await tx.openingPlanItem.deleteMany({ where: { questionId: { in: retired.map(({ id }) => id) } } });

  await tx.reading.deleteMany({
    where: { unitId: unit.id, id: { notIn: draft.readings.flatMap((reading) => reading.id ?? []) } },
  });
  for (const { id, ...reading } of draft.readings) {
    const data = {
      ...reading,
      discussionQuestion: reading.discussionQuestion || null,
      references: reading.references || null,
    };
    if (id) await tx.reading.update({ where: { id }, data });
    else await tx.reading.create({ data: { ...data, unitId: unit.id } });
  }

  const noLongerReady: string[] = [];
  for (const userId of learners.toSorted()) {
    const readiness = await refreshUnitReadiness(tx, userId, unit.id, now);
    if (readyBefore.has(userId) && !readiness.isReady) noLongerReady.push(userId);
  }
  const names = await tx.user.findMany({ where: { id: { in: noLongerReady } }, select: { name: true, email: true } });
  return {
    learners: learners.length,
    noLongerReady: names.map((row) => row.name ?? row.email).sort((a, b) => a.localeCompare(b, "id")),
    newQuestions,
    retiredQuestions: retiredNow,
  };
}

async function loadWatchedRanges(tx: Tx, videoId: string) {
  await tx.$executeRaw`SELECT 1 FROM "SegmentWatch" w JOIN "VideoSegment" s ON s.id = w."segmentId"
    WHERE s."videoId" = ${videoId} ORDER BY w."userId", w."segmentId" FOR UPDATE OF w`;
  const watches = await tx.segmentWatch.findMany({
    where: { segment: { videoId } },
    include: { segment: { select: { startSec: true, endSec: true } } },
  });
  const byUser = new Map<string, { startSec: number; endSec: number; completedAt: Date | null }[]>();
  for (const { userId, segment, maxWatchedSec, completedAt } of watches) {
    const endSec = completedAt ? segment.endSec : Math.min(segment.endSec, segment.startSec + maxWatchedSec);
    byUser.set(userId, [...(byUser.get(userId) ?? []), { startSec: segment.startSec, endSec, completedAt }]);
  }
  return byUser;
}

/** Mengembalikan true bila soal baru dibuat. Id soal dan pilihan lama dipertahankan. */
async function writeQuestion(tx: Tx, videoId: string, draft: QuestionDraft, segmentId: string | null): Promise<boolean> {
  const kind = segmentId ? ("SEGMENT" as const) : ("CLOSING" as const);
  const options = draft.options.map(({ id, ...option }, i) => ({ id, data: { ...option, order: i + 1 } }));
  if (!draft.id) {
    if (isQuestionBlank(draft)) return false;
    await tx.question.create({
      data: { videoId, kind, segmentId, prompt: draft.prompt, options: { create: options.map((o) => o.data) } },
    });
    return true;
  }
  await tx.question.update({ where: { id: draft.id }, data: { kind, segmentId, prompt: draft.prompt } });
  const kept = options.flatMap((option) => option.id ?? []);
  const removed = await tx.questionOption.findMany({
    where: { questionId: draft.id, id: { notIn: kept } },
    include: { _count: { select: { attempts: true } } },
  });
  // Menghapus pilihan ikut menghapus riwayat percobaan yang memilihnya.
  const used = removed.find((option) => option._count.attempts > 0);
  if (used) {
    throw new AccessError(
      409,
      `Pilihan "${used.label}" sudah pernah dijawab mahasiswa. Ubah teksnya, jangan dihapus.`,
    );
  }
  await tx.questionOption.deleteMany({ where: { id: { in: removed.map((option) => option.id) } } });
  await tx.$executeRaw`UPDATE "QuestionOption" SET "order" = -"order" WHERE "questionId" = ${draft.id}`;
  for (const { id, data } of options) {
    if (id) await tx.questionOption.update({ where: { id }, data });
    else await tx.questionOption.create({ data: { ...data, questionId: draft.id } });
  }
  return false;
}

// ───────────────────────── Pertemuan dan jadwal rilis ─────────────────────────

/** Masalah pada unit wajib sebuah pertemuan. Kosong berarti boleh dibagikan. */
export async function findReleaseIssues(db: Db | Tx, classId: string, meetingId: string) {
  const links = await db.meetingUnit.findMany({
    where: { meetingId, isRequired: true, meeting: { classId } },
    orderBy: { unit: { number: "asc" } },
  });
  const units: LoadedUnit[] = [];
  for (const link of links) units.push(await loadUnit(db, classId, link.unitId));
  return units
    .map((unit) => ({ unitNumber: unit.number, issues: findDraftIssues(toDraft(unit)) }))
    .filter((row) => row.issues.length > 0);
}

export const meetingSchema = z.object({
  meetingId: idSchema,
  title: z.string().trim().min(1).max(200),
  shortTitle: z.string().trim().min(1).max(80),
  objective: z.string().trim().min(1).max(600),
  output: z.string().trim().max(200),
  note: z.string().trim().max(600),
  units: z.array(z.object({ unitId: idSchema, isRequired: z.boolean() })).max(20),
});

export async function saveMeeting(db: Db, user: CurrentUser, classId: string, input: z.infer<typeof meetingSchema>) {
  await getEditableClass(db, user, classId);
  const { meetingId, units, note, ...fields } = input;
  await db.$transaction(async (tx) => {
    const meeting = await lockRelease(tx, classId, meetingId);
    const unitIds = [...new Set(units.map((unit) => unit.unitId))];
    if (unitIds.length !== units.length || (await tx.unit.count({ where: { id: { in: unitIds }, classId } })) !== units.length) {
      throw new AccessError(404, "Unit tidak ditemukan di kelas ini.");
    }
    await tx.meeting.update({ where: { id: meetingId }, data: { ...fields, note: note || null } });
    await tx.meetingUnit.deleteMany({ where: { meetingId } });
    await tx.meetingUnit.createMany({ data: units.map((unit) => ({ ...unit, meetingId })) });
    if (meeting.opensAt) await assertReleasable(tx, classId, meetingId);
  });
}

export const releaseSchema = z.object({
  meetingId: idSchema,
  /** `NOW`, `CLOSE`, sekian hari sebelum kelas, atau waktu WIB. */
  opens: z.union([z.enum(["NOW", "CLOSE", "DAYS_7", "DAYS_5"]), z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)]),
});

export async function setRelease(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof releaseSchema>,
  now = new Date(),
): Promise<Date | null> {
  await getEditableClass(db, user, classId);
  return db.$transaction(async (tx) => {
    const meeting = await lockRelease(tx, classId, input.meetingId);
    let opensAt: Date | null;
    if (input.opens === "CLOSE") opensAt = null;
    else if (input.opens === "NOW") opensAt = now;
    else if (input.opens === "DAYS_7" || input.opens === "DAYS_5") {
      if (!meeting.startsAt) throw new AccessError(422, "Isi dulu tanggal pertemuan ini di Pengaturan kelas.");
      opensAt = new Date(meeting.startsAt.getTime() - (input.opens === "DAYS_7" ? 7 : 5) * DAY);
    } else {
      opensAt = fromWibInput(input.opens);
      if (!opensAt) throw new AccessError(422, "Waktu rilis tidak sah.");
    }
    if (input.opens !== "NOW" && opensAt && meeting.startsAt && opensAt >= meeting.startsAt) {
      throw new AccessError(422, "Materi perlu dibuka sebelum kelas dimulai.");
    }
    if (opensAt) await assertReleasable(tx, classId, meeting.id);
    await tx.meeting.update({ where: { id: meeting.id }, data: { opensAt } });
    return opensAt;
  });
}

/** Rilis dan penyimpanan unit saling menunggu, sehingga materi cacat tidak lolos di antaranya. */
async function lockRelease(tx: Tx, classId: string, meetingId: string) {
  await lockKey(tx, `rilis:${meetingId}`);
  const meeting = await tx.meeting.findFirst({ where: { id: meetingId, classId } });
  if (!meeting) throw new AccessError(404, "Pertemuan tidak ditemukan di kelas ini.");
  return meeting;
}

async function assertReleasable(tx: Tx, classId: string, meetingId: string) {
  await tx.$executeRaw`SELECT 1 FROM "UnitVideo" v JOIN "MeetingUnit" m ON m."unitId" = v."unitId"
    WHERE m."meetingId" = ${meetingId} ORDER BY v.id FOR UPDATE OF v`;
  const [first] = await findReleaseIssues(tx, classId, meetingId);
  if (first) {
    throw new AccessError(
      409,
      `Unit ${first.unitNumber} belum dapat dibagikan: ${first.issues.map((i) => ISSUE_LABEL[i].toLowerCase()).join("; ")}.`,
    );
  }
}
