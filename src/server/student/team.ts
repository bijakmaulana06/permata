import { z } from "zod";
import { findSubmissionBlockers, isWorkEditable, FEASIBILITY_LABEL, evaluateStageGate } from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStudentClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import { httpUrl } from "./http-url";
import {
  describeBlocker,
  ensureWork,
  getActiveTeam,
  loadSubmissionInput,
  lockWork,
  memberName,
} from "./team-access";
import { getWritableClass } from "./classes";

/** Isian bersama dan namanya di riwayat suntingan. */
export const SHARED_FIELDS = {
  tpackContent: "Alasan isi",
  tpackPedagogy: "Alasan pedagogi",
  tpackTechnology: "Alasan teknologi",
  externalUrl: "Tautan luar",
} as const;
export type SharedField = keyof typeof SHARED_FIELDS;

export const fieldSchema = z
  .object({
    workId: z.string().min(1),
    field: z.enum(["tpackContent", "tpackPedagogy", "tpackTechnology", "externalUrl"]),
    value: z.string().trim().max(5000),
    /** Isi yang dilihat penyunting saat mulai menulis. */
    base: z.string().max(5000),
  })
  .refine((input) => input.field !== "externalUrl" || httpUrl.safeParse(input.value).success);
const noteText = z.string().trim().min(2).max(1000);
const noteFields = z.object({ tool: noteText, assistedPart: noteText, verification: noteText });
export const aiNoteSchema = z.object({
  workId: z.string().min(1),
  note: noteFields,
  /** Kosong berarti catatan baru. */
  edit: z.object({ id: z.string().min(1), base: z.object({ tool: z.string(), assistedPart: z.string(), verification: z.string() }) }).optional(),
});
export const taskSchema = z.object({
  workId: z.string().min(1),
  title: z.string().trim().min(3).max(200),
  assigneeId: z.string().min(1).nullable(),
});
export const reviewSchema = z.object({
  pairId: z.string().min(1),
  praise: z.string().trim().min(10).max(2000),
  suggestion: z.string().trim().min(10).max(2000),
});
export const revisionSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["Diterima", "Diterima sebagian", "Tidak diterima"]),
  reason: z.string().trim().min(10).max(1000),
});

// ───────────────────────── Penyuntingan bersama ─────────────────────────

export type SaveOutcome<T> =
  | { saved: true; value: T }
  /** Rekan mengubah isian yang sama. Tidak ada yang ditimpa; penyunting memilih. */
  | { saved: false; current: T | null; changedBy: string | null; changedAt: Date | null };

const lastEdit = async (tx: Tx, workId: string, field: string) => {
  const edit = await tx.workEditLog.findFirst({
    where: { workId, field },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
  return { changedBy: edit?.user?.name ?? null, changedAt: edit?.createdAt ?? null };
};

/** Menyimpan hanya bila isi di server masih sama dengan yang dilihat penyunting. */
export function saveSharedField(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof fieldSchema>,
): Promise<SaveOutcome<string>> {
  return db.$transaction(async (tx) => {
    const work = await lockWork(tx, user, input.workId, { editable: true });
    const current = work[input.field] ?? "";
    const field = SHARED_FIELDS[input.field];
    if (current === input.value) return { saved: true, value: current };
    if (current !== input.base) return { saved: false, current, ...(await lastEdit(tx, work.id, field)) };
    await tx.teamStageWork.update({
      where: { id: work.id },
      data: { [input.field]: input.field === "externalUrl" ? input.value || null : input.value },
    });
    await tx.workEditLog.create({
      data: { workId: work.id, userId: user.id, field, before: current || null, after: input.value || null },
    });
    return { saved: true, value: input.value };
  });
}

type NoteFields = z.infer<typeof noteFields>;
const NOTE_FIELD = "Catatan AI";
const describeNote = (note: NoteFields) => `${note.tool}; ${note.assistedPart}; ${note.verification}`;
const pickNote = ({ tool, assistedPart, verification }: NoteFields): NoteFields => ({ tool, assistedPart, verification });

export function saveAiNote(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof aiNoteSchema>,
): Promise<SaveOutcome<NoteFields>> {
  return db.$transaction(async (tx) => {
    const work = await lockWork(tx, user, input.workId, { editable: true });
    if (!input.edit) {
      await tx.aiNote.create({ data: { workId: work.id, ...input.note } });
      await tx.workEditLog.create({
        data: { workId: work.id, userId: user.id, field: NOTE_FIELD, after: describeNote(input.note) },
      });
      return { saved: true, value: input.note };
    }
    const row = await tx.aiNote.findFirst({ where: { id: input.edit.id, workId: work.id } });
    const current = row && pickNote(row);
    if (!current || describeNote(current) !== describeNote(input.edit.base)) {
      return { saved: false, current, ...(await lastEdit(tx, work.id, NOTE_FIELD)) };
    }
    await tx.aiNote.update({ where: { id: row.id }, data: input.note });
    await tx.workEditLog.create({
      data: {
        workId: work.id,
        userId: user.id,
        field: NOTE_FIELD,
        before: describeNote(current),
        after: describeNote(input.note),
      },
    });
    return { saved: true, value: input.note };
  });
}

export async function deleteAiNote(db: Db, user: CurrentUser, noteId: string) {
  const note = await db.aiNote.findUnique({ where: { id: noteId } });
  if (!note) throw new AccessError(404, "Catatan sudah dihapus.");
  await db.$transaction(async (tx) => {
    await lockWork(tx, user, note.workId, { editable: true });
    const { count } = await tx.aiNote.deleteMany({ where: { id: noteId } });
    if (count === 0) return;
    await tx.workEditLog.create({
      data: { workId: note.workId, userId: user.id, field: NOTE_FIELD, before: describeNote(note) },
    });
  });
}

// ───────────────────────── Tugas anggota ─────────────────────────

export async function addTask(db: Db, user: CurrentUser, input: z.infer<typeof taskSchema>) {
  await db.$transaction(async (tx) => {
    const work = await lockWork(tx, user, input.workId, { editable: true });
    if (input.assigneeId) {
      const isMember = await tx.teamMembership.count({
        where: { teamId: work.teamId, userId: input.assigneeId, leftAt: null },
      });
      if (isMember === 0) throw new AccessError(422, "Pilih anggota tim yang aktif.");
    }
    await tx.teamTask.create({
      data: { teamId: work.teamId, stageId: work.stageId, title: input.title, assigneeId: input.assigneeId },
    });
  });
}

/** Tugas dicentang oleh pemiliknya. Tugas tanpa pemilik boleh dicentang siapa pun di tim. */
export async function setTaskDone(db: Db, user: CurrentUser, taskId: string, isDone: boolean, now = new Date()) {
  const task = await db.teamTask.findUnique({ where: { id: taskId }, include: { stage: true } });
  const team = task && (await getActiveTeam(db, user, task.stage.classId));
  if (!task || !team || team.id !== task.teamId) throw new AccessError(404, "Tugas tidak ditemukan.");
  if (task.assigneeId && task.assigneeId !== user.id) {
    throw new AccessError(403, "Tugas ini hanya dapat dicentang oleh anggota yang mengerjakannya.");
  }
  const work = await ensureWork(db, team.id, task.stage);
  await db.$transaction(async (tx) => {
    await lockWork(tx, user, work.id, { editable: true });
    await tx.teamTask.update({ where: { id: task.id }, data: { doneAt: isDone ? (task.doneAt ?? now) : null } });
  });
}

// ───────────────────────── Telaah silang dan revisi ─────────────────────────

export async function saveReview(db: Db, user: CurrentUser, input: z.infer<typeof reviewSchema>) {
  const pair = await db.peerReviewPair.findUnique({ where: { id: input.pairId }, include: { stage: true } });
  const team = pair && (await getActiveTeam(db, user, pair.stage.classId));
  if (!pair || !team || team.id !== pair.reviewerTeamId) throw new AccessError(404, "Telaah tidak ditemukan.");
  await getWritableClass(db, user, pair.stage.classId);
  const text = { praise: input.praise, suggestion: input.suggestion };
  await db.peerReview.upsert({
    where: { pairId_authorId: { pairId: pair.id, authorId: user.id } },
    create: { pairId: pair.id, authorId: user.id, ...text },
    update: text,
  });
}

export async function answerRevision(db: Db, user: CurrentUser, input: z.infer<typeof revisionSchema>) {
  const entry = await db.revisionEntry.findUnique({ where: { id: input.id } });
  if (!entry) throw new AccessError(404, "Masukan tidak ditemukan.");
  await db.$transaction(async (tx) => {
    // Tanggapan pertama boleh ditulis kapan saja; mengubahnya hanya saat ruang terbuka.
    const fresh = await tx.revisionEntry.findUniqueOrThrow({ where: { id: entry.id } });
    await lockWork(tx, user, entry.workId, { editable: fresh.decision !== null });
    await tx.revisionEntry.update({
      where: { id: entry.id },
      data: { decision: input.decision, reason: input.reason },
    });
    await tx.workEditLog.create({
      data: {
        workId: entry.workId,
        userId: user.id,
        field: "Tanggapan revisi",
        before: fresh.decision,
        after: `${input.decision}: ${input.reason}`,
      },
    });
  });
}

// ───────────────────────── Kirim Tahap ─────────────────────────

/** Syarat dihitung ulang di dalam kunci yang sama dengan semua penyuntingan. */
export async function submitStage(db: Db, user: CurrentUser, workId: string, now = new Date()) {
  await db.$transaction(async (tx) => {
    const work = await lockWork(tx, user, workId, { editable: true });
    const blockers = findSubmissionBlockers(await loadSubmissionInput(tx, work.id));
    if (blockers.length > 0) {
      throw new AccessError(409, `Tahap belum dapat dikirim. Masih ada ${blockers.length} syarat yang belum lengkap.`);
    }
    await tx.teamStageWork.update({
      where: { id: work.id },
      data: { status: "SUBMITTED", submittedAt: now, submittedById: user.id },
    });
    await tx.workEditLog.create({
      data: { workId: work.id, userId: user.id, field: "Kirim Tahap", after: `Tahap ${work.stage.number} dikirim` },
    });
  });
}

// ───────────────────────── Tampilan ─────────────────────────

export async function getTeamRoom(db: Db, user: CurrentUser, classId: string, requestedStage?: number) {
  await getStudentClass(db, user, classId);
  const team = await getActiveTeam(db, user, classId);
  if (!team) return null;

  const stages = await db.stage.findMany({
    where: { classId },
    orderBy: { number: "asc" },
    include: { works: { where: { teamId: team.id } } },
  });
  const states = stages.map((stage, i) => {
    const previous = i === 0 ? "PASSED" : stages[i - 1].works[0]?.status;
    return { stage, isOpen: previous === "PASSED", status: stage.works[0]?.status ?? null };
  });
  const active =
    states.find((item) => item.stage.number === requestedStage) ??
    states.find((item) => item.isOpen && item.status !== "PASSED") ??
    states.findLast((item) => item.isOpen);
  if (!active) return null;
  const { stage } = active;

  const work = active.isOpen ? await ensureWork(db, team.id, stage) : null;
  const names = new Map(team.members.map((member) => [member.userId, memberName(member)]));
  const nameOf = (id: string | null) => (id ? (names.get(id) ?? "Mantan anggota") : null);

  return {
    team: {
      number: team.number,
      name: team.name,
      productTitle: team.productTitle,
      productBrief: team.productBrief,
      targetGrade: team.targetGrade,
      partnerSchool: team.partnerSchool,
      members: team.members.map((member) => ({
        id: member.userId,
        name: memberName(member),
        duty: member.duty,
        isLeader: member.userId === team.leaderId,
        isSelf: member.userId === user.id,
      })),
    },
    stages: states.map((item) => ({
      number: item.stage.number,
      name: item.stage.name,
      isOpen: item.isOpen,
      status: item.isOpen ? (item.status ?? "DRAFT") : null,
    })),
    stage: {
      id: stage.id,
      number: stage.number,
      name: stage.name,
      deliverable: stage.deliverable,
      requirement: stage.requirement,
      dueAt: stage.assessmentDueAt,
    },
    work: work && (await loadWork(db, work.id, nameOf)),
    review: await loadReview(db, user, team.id, stage.id),
  };
}
export type TeamRoom = NonNullable<Awaited<ReturnType<typeof getTeamRoom>>>;
export type WorkView = NonNullable<TeamRoom["work"]>;

async function loadWork(db: Db, workId: string, nameOf: (id: string | null) => string | null) {
  const work = await db.teamStageWork.findUniqueOrThrow({
    where: { id: workId },
    include: {
      stage: true,
      aiNotes: { orderBy: { createdAt: "asc" } },
      files: { orderBy: { createdAt: "asc" } },
      edits: { orderBy: { createdAt: "desc" }, take: 30, include: { user: { select: { name: true } } } },
      revisions: { orderBy: { createdAt: "desc" } },
      evaluations: { orderBy: { round: "desc" }, take: 1, include: { scores: true } },
      validations: { where: { kind: "PARTNER_TEACHER" }, orderBy: { submittedAt: "desc" } },
    },
  });
  const [indicators, tasks, input] = await Promise.all([
    db.stageIndicator.findMany({ where: { stageNumber: work.stage.number }, orderBy: { order: "asc" } }),
    db.teamTask.findMany({ where: { teamId: work.teamId, stageId: work.stageId }, orderBy: { id: "asc" } }),
    loadSubmissionInput(db, work.id),
  ]);
  const evaluation = work.evaluations[0];
  const hazard = work.validations.find((item) => item.hasHazard && !item.hazardResolvedAt);
  const validation = work.validations[0];

  return {
    id: work.id,
    status: work.status,
    isEditable: isWorkEditable(work.status),
    submittedAt: work.submittedAt,
    submittedBy: nameOf(work.submittedById),
    fields: {
      tpackContent: work.tpackContent,
      tpackPedagogy: work.tpackPedagogy,
      tpackTechnology: work.tpackTechnology,
      externalUrl: work.externalUrl ?? "",
    },
    aiNotes: work.aiNotes.map(({ id, tool, assistedPart, verification }) => ({ id, tool, assistedPart, verification })),
    files: work.files.map((file) => ({
      id: file.id,
      fileName: file.fileName,
      sizeBytes: file.sizeBytes,
      isReady: file.status === "READY",
      uploader: nameOf(file.uploaderId),
      completedAt: file.completedAt,
    })),
    tasks: tasks.map((task) => ({
      id: task.id,
      title: task.title,
      assigneeId: task.assigneeId,
      assignee: nameOf(task.assigneeId),
      isDone: task.doneAt !== null,
    })),
    edits: work.edits.map((edit) => ({
      id: edit.id,
      by: edit.user?.name ?? "Sistem",
      field: edit.field,
      before: edit.before,
      after: edit.after,
      at: edit.createdAt,
    })),
    revisions: work.revisions.map((entry) => ({
      id: entry.id,
      source: entry.source === "LECTURER" ? "Dosen" : "Guru mitra",
      feedback: entry.feedback,
      decision: entry.decision,
      reason: entry.reason,
    })),
    indicators: indicators.map((indicator) => ({
      id: indicator.id,
      name: indicator.name,
      evidence: indicator.evidence,
      criterion: indicator.criterion,
      assessor: indicator.assessor,
      score: evaluation?.scores.find((score) => score.indicatorId === indicator.id)?.score ?? null,
    })),
    evaluation: evaluation && {
      round: evaluation.round,
      percent: evaluation.percent,
      passed: evaluation.passed,
      hasScoreOne: evaluation.hasScoreOne,
      note: evaluation.note,
      decidedAt: evaluation.decidedAt,
      label:
        evaluation.scores.length === 5 ? evaluateStageGate(evaluation.scores.map((score) => score.score)).label : null,
    },
    validation: validation && {
      percent: Number(validation.percent),
      label: FEASIBILITY_LABEL[validation.category],
    },
    hazardNote: hazard ? (hazard.hazardNote ?? "Guru mitra menandai kesalahan materi yang membahayakan siswa.") : null,
    blockers: findSubmissionBlockers(input).map((blocker) =>
      describeBlocker(blocker, input, (id) => nameOf(id) ?? "Mahasiswa"),
    ),
  };
}

/**
 * Telaah silang. Tim penerima hanya mendapat teks pujian dan saran: tanpa nama,
 * tanpa id penulis, tanpa nama tim penelaah, dan tanpa waktu kirim.
 */
async function loadReview(db: Db, user: CurrentUser, teamId: string, stageId: string) {
  const [giving, receiving] = await Promise.all([
    db.peerReviewPair.findUnique({
      where: { stageId_reviewerTeamId: { stageId, reviewerTeamId: teamId } },
      include: {
        targetTeam: {
          include: {
            works: {
              where: { stageId },
              include: {
                files: {
                  where: { status: "READY" },
                  orderBy: { completedAt: "desc" },
                  // Tanpa nama pengunggah: penelaah hanya memerlukan berkasnya.
                  select: { id: true, fileName: true, sizeBytes: true },
                },
              },
            },
          },
        },
        reviews: { where: { authorId: user.id } },
      },
    }),
    db.peerReviewPair.findUnique({
      where: { stageId_targetTeamId: { stageId, targetTeamId: teamId } },
      include: { reviews: { select: { praise: true, suggestion: true }, orderBy: { praise: "asc" } } },
    }),
  ]);
  const target = giving?.targetTeam;
  const work = target?.works[0];
  const own = giving?.reviews[0];
  return {
    giving:
      giving && target
        ? {
            pairId: giving.id,
            teamName: target.name,
            productTitle: target.productTitle,
            productBrief: target.productBrief,
            targetGrade: target.targetGrade,
            reasons: work ? [work.tpackContent, work.tpackPedagogy, work.tpackTechnology] : null,
            externalUrl: work?.externalUrl ?? null,
            files: work?.files ?? [],
            own: own ? { praise: own.praise, suggestion: own.suggestion } : null,
          }
        : null,
    received: receiving?.reviews.map(({ praise, suggestion }) => ({ praise, suggestion })) ?? [],
  };
}
