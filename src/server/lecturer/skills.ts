import { z } from "zod";
import { canFinalizeByOverride, classMastery, INDICATORS_PER_SKILL } from "@/lib/pedagogy-rules";
import type { SkillKey } from "@/generated/prisma/client";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import { refreshSkillResults } from "@/server/skill-results";
import {
  getEditableClass,
  idSchema,
  listActiveStudents,
  lockKey,
  LONG_TX,
  notify,
  requireActiveStudent,
  scoreSchema,
} from "./scope";

export const skillKeySchema = z.enum(["CRITICAL_THINKING", "CREATIVITY", "COMMUNICATION", "COLLABORATION"]);

const toNumber = (value: { toString(): string } | null) => (value === null ? null : Number(value));

/** Tingkat 1 sampai 4 untuk sebaran. Hanya tampilan; ketuntasan tetap memakai angka utuh. */
const levelOf = (score: number) => Math.min(4, Math.max(1, Math.round(score)));

async function requireStage(db: Db | Tx, classId: string, stageId: string) {
  const stage = await db.stage.findFirst({ where: { id: stageId, classId } });
  if (!stage) throw new AccessError(404, "Tahap tidak ditemukan di kelas ini.");
  return stage;
}

export async function getSkillBoard(
  db: Db,
  user: CurrentUser,
  classId: string,
  stageNumber: number | undefined,
  now = new Date(),
) {
  const classroom = await getStaffClass(db, user, classId);
  const [students, stages, skills] = await Promise.all([
    listActiveStudents(db, classId),
    db.stage.findMany({ where: { classId }, orderBy: { number: "asc" } }),
    db.skill.findMany({ orderBy: { order: "asc" }, select: { key: true, name: true } }),
  ]);
  const studentIds = students.map((student) => student.id);
  const results = await db.skillStageResult.findMany({
    where: { stage: { classId }, studentId: { in: studentIds } },
    include: { finalizedBy: { select: { name: true } } },
  });
  const isScored = (stageId: string) => results.some((row) => row.stageId === stageId && row.lecturerAvg !== null);
  const stage =
    stages.find((row) => row.number === stageNumber) ?? stages.findLast((row) => isScored(row.id)) ?? stages[0];
  if (!stage) throw new AccessError(404, "Kelas ini belum memiliki tahap.");
  const own = results.filter((row) => row.stageId === stage.id);
  const actions = await db.improvementAction.findMany({
    where: { stageId: stage.id, studentId: { in: studentIds } },
  });

  const rows = students.map((student) => ({
    id: student.id,
    name: student.name,
    studentNumber: student.studentNumber,
    team: student.team,
    skills: skills.map(({ key }) => {
      const result = own.find((row) => row.studentId === student.id && row.skillKey === key);
      const action = actions.find((row) => row.studentId === student.id && row.skillKey === key);
      const status = result?.status ?? ("WAITING_LECTURER" as const);
      return {
        key,
        status,
        lecturerAvg: toNumber(result?.lecturerAvg ?? null),
        peerAvg: toNumber(result?.peerAvg ?? null),
        selfAvg: toNumber(result?.selfAvg ?? null),
        peerCount: result?.peerCount ?? 0,
        finalScore: toNumber(result?.finalScore ?? null),
        metTarget: result?.metTarget ?? null,
        finalizedAt: result?.finalizedAt ?? null,
        finalizedBy: result?.finalizedBy?.name ?? null,
        canFinalize: result ? canFinalize(result, stage.assessmentDueAt, now) : false,
        action: action
          ? {
              requestNote: action.requestNote,
              action: action.action,
              visibleAt: action.visibleAt,
              submittedAt: action.submittedAt,
            }
          : null,
      };
    }),
  }));

  return {
    classroom,
    stages: stages.map(({ id, number, name }) => ({ id, number, name, isScored: isScored(id) })),
    stage: {
      id: stage.id,
      number: stage.number,
      name: stage.name,
      target: Number(stage.target),
      assessmentDueAt: stage.assessmentDueAt,
      isPastDue: stage.assessmentDueAt !== null && stage.assessmentDueAt < now,
    },
    students: rows,
    distribution: skills.map((skill, i) => {
      const cells = rows.map((row) => row.skills[i]);
      const levels = [0, 0, 0, 0];
      for (const cell of cells) if (cell.finalScore !== null) levels[levelOf(cell.finalScore) - 1] += 1;
      return {
        ...skill,
        levels,
        unscored: cells.filter((cell) => cell.finalScore === null).length,
        mastery: classMastery(cells.filter((cell) => cell.metTarget).length, rows.length),
      };
    }),
  };
}
export type SkillBoard = Awaited<ReturnType<typeof getSkillBoard>>;

function canFinalize(
  row: { status: SkillBoardStatus; finalizedAt: Date | null },
  dueAt: Date | null,
  now: Date,
): boolean {
  return (
    row.finalizedAt === null &&
    canFinalizeByOverride(
      // Aturan hanya membaca status; angka lain tidak memengaruhi izin ini.
      {
        status: row.status,
        lecturerAvg: null,
        peerAvg: null,
        selfAvg: null,
        peerCount: 0,
        finalScore: null,
        metTarget: null,
        needsSupport: false,
        weights: null,
      },
      dueAt,
      now,
    )
  );
}
type SkillBoardStatus = "WAITING_LECTURER" | "WAITING_PEER" | "PROVISIONAL" | "FINAL";

/** Lembar penilaian satu mahasiswa beserta rubrik tahap itu. */
export async function getScoreSheet(
  db: Db,
  user: CurrentUser,
  classId: string,
  stageNumber: number,
  studentId: string,
) {
  await getStaffClass(db, user, classId);
  const stage = await db.stage.findUnique({ where: { classId_number: { classId, number: stageNumber } } });
  if (!stage) throw new AccessError(404, "Tahap tidak ditemukan di kelas ini.");
  const student = await requireActiveStudent(db, classId, studentId);
  const [skills, scores] = await Promise.all([
    db.skill.findMany({
      orderBy: { order: "asc" },
      include: {
        indicators: { orderBy: { order: "asc" } },
        levels: { orderBy: { score: "asc" } },
        stageFocus: { where: { stageNumber } },
      },
    }),
    lecturerScores(db, studentId, stage.id),
  ]);
  return {
    student: { id: student.id, name: student.name },
    stageId: stage.id,
    version: scoreVersion(scores),
    skills: skills.map((skill) => ({
      key: skill.key,
      name: skill.name,
      performance: skill.stageFocus[0]?.performance ?? "",
      evidence: skill.stageFocus[0]?.evidence ?? "",
      levels: skill.levels.map(({ score, label, descriptor }) => ({ score, label, descriptor })),
      indicators: skill.indicators.map((indicator) => ({
        id: indicator.id,
        name: indicator.name,
        description: indicator.description,
        score: scores.find((row) => row.indicatorId === indicator.id)?.score ?? null,
      })),
    })),
  };
}
export type ScoreSheet = Awaited<ReturnType<typeof getScoreSheet>>;

const lecturerScores = (db: Db | Tx, studentId: string, stageId: string) =>
  db.skillScore.findMany({ where: { studentId, stageId, source: "LECTURER" }, orderBy: { indicatorId: "asc" } });

const scoreVersion = (scores: { indicatorId: string; assessorId: string; score: number }[]) =>
  scores.map((row) => `${row.indicatorId}:${row.score}`).join("|");

export const saveScoresSchema = z.object({
  stageId: idSchema,
  studentId: idSchema,
  version: z.string().max(4000),
  scores: z.array(z.object({ indicatorId: idSchema, score: scoreSchema })).min(INDICATORS_PER_SKILL).max(20),
});

/** Kunci yang sama dengan `refreshSkillResults`, diambil lebih awal agar bacaan ikut terjaga. */
const lockResults = (tx: Tx, studentId: string, stageId: string) => lockKey(tx, `${studentId}:${stageId}`);

/**
 * Satu kelas memiliki satu skor Dosen per indikator. Bila Dosen pengampu lain
 * sudah mengisi, skor terbaru menggantikannya, dengan syarat ia sempat melihatnya.
 */
export async function saveLecturerScores(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof saveScoresSchema>,
) {
  await getEditableClass(db, user, classId);
  const { stageId, studentId } = input;
  return db.$transaction(async (tx) => {
    await requireStage(tx, classId, stageId);
    await requireActiveStudent(tx, classId, studentId);
    await lockResults(tx, studentId, stageId);
    const current = await lecturerScores(tx, studentId, stageId);
    if (scoreVersion(current) !== input.version) {
      throw new AccessError(409, "Skor ini baru saja diubah dari layar lain. Muat ulang sebelum menyimpan.");
    }

    const indicators = await tx.skillIndicator.findMany();
    const given = new Map(input.scores.map((row) => [row.indicatorId, row.score]));
    if (given.size !== input.scores.length || [...given.keys()].some((id) => !indicators.some((i) => i.id === id))) {
      throw new AccessError(422, "Indikator tidak dikenali. Muat ulang halaman ini.");
    }
    for (const key of new Set(indicators.map((indicator) => indicator.skillKey))) {
      const count = indicators.filter((indicator) => indicator.skillKey === key && given.has(indicator.id)).length;
      if (count !== 0 && count !== INDICATORS_PER_SKILL) {
        throw new AccessError(422, "Isi kelima indikator pada setiap keterampilan yang dinilai.");
      }
    }
    await tx.skillScore.deleteMany({
      where: { studentId, stageId, source: "LECTURER", indicatorId: { in: [...given.keys()] } },
    });
    await tx.skillScore.createMany({
      data: [...given].map(([indicatorId, score]) => ({
        studentId,
        stageId,
        indicatorId,
        score,
        assessorId: user.id,
        source: "LECTURER" as const,
      })),
    });
    return refreshSkillResults(tx, studentId, stageId);
  }, LONG_TX);
}

export const finalizeSchema = z.object({
  stageId: idSchema,
  /** Kosong berarti semua mahasiswa aktif di kelas. */
  studentId: idSchema.nullable(),
  skillKey: skillKeySchema.nullable(),
});

/** "Tetapkan Skor Akhir": hanya setelah tenggat, saat sejawat belum lengkap. */
export async function finalizeScores(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof finalizeSchema>,
  now = new Date(),
): Promise<number> {
  await getEditableClass(db, user, classId);
  return db.$transaction(async (tx) => {
    const stage = await requireStage(tx, classId, input.stageId);
    if (!stage.assessmentDueAt || stage.assessmentDueAt >= now) {
      throw new AccessError(409, "Skor akhir baru dapat ditetapkan setelah tenggat penilaian tahap ini lewat.");
    }
    const studentIds = input.studentId
      ? [(await requireActiveStudent(tx, classId, input.studentId)).id]
      : (await listActiveStudents(tx, classId)).map((student) => student.id);
    let count = 0;
    // Urutan tetap mencegah dua Dosen saling menunggu kunci.
    for (const studentId of studentIds.toSorted()) {
      await lockResults(tx, studentId, stage.id);
      const results = await refreshSkillResults(tx, studentId, stage.id);
      const eligible = [...results]
        .filter(([key]) => !input.skillKey || key === input.skillKey)
        .filter(([, result]) => canFinalizeByOverride(result, stage.assessmentDueAt, now))
        .map(([key]) => key);
      if (eligible.length === 0) continue;
      await tx.skillStageResult.updateMany({
        where: { studentId, stageId: stage.id, skillKey: { in: eligible } },
        data: { finalizedById: user.id, finalizedAt: now },
      });
      await refreshSkillResults(tx, studentId, stage.id);
      count += eligible.length;
    }
    if (count === 0) {
      throw new AccessError(409, "Tidak ada skor yang perlu ditetapkan. Skor Dosen belum diisi atau sejawat sudah lengkap.");
    }
    return count;
  }, LONG_TX);
}

export const improvementSchema = z.object({
  stageId: idSchema,
  studentId: idSchema,
  skillKey: skillKeySchema,
  note: z.string().trim().min(5).max(800),
});

export async function requestImprovement(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof improvementSchema>,
  now = new Date(),
) {
  await getEditableClass(db, user, classId);
  const { stageId, studentId, skillKey } = input;
  const key = { studentId_stageId_skillKey: { studentId, stageId, skillKey } };
  await db.$transaction(async (tx) => {
    const stage = await requireStage(tx, classId, stageId);
    await requireActiveStudent(tx, classId, studentId);
    await lockResults(tx, studentId, stageId);
    const result = await tx.skillStageResult.findUnique({ where: key, include: { skill: true } });
    if (result?.metTarget !== false) {
      throw new AccessError(409, "Tindakan perbaikan hanya diminta untuk skor di bawah target tahap.");
    }
    // Isian lama tetap terbaca mahasiswa; `submittedAt` dikosongkan agar ia memperbaruinya.
    const data = { requestNote: input.note, requestedAt: now, submittedAt: null };
    await tx.improvementAction.upsert({ where: key, create: { studentId, stageId, skillKey, ...data }, update: data });
    await notify(tx, [studentId], {
      title: `Tindakan perbaikan: ${result.skill.name}, Tahap ${stage.number}`,
      body: input.note,
      href: "/mahasiswa/portofolio",
    });
  });
}

/** Hitung ulang semua tahap yang sudah memiliki skor, setelah susunan tim berubah. */
export async function refreshStudentsAfterMove(tx: Tx, classId: string, studentIds: readonly string[]) {
  const pairs = await tx.skillScore.findMany({
    where: { studentId: { in: [...studentIds] }, stage: { classId } },
    select: { studentId: true, stageId: true },
    distinct: ["studentId", "stageId"],
  });
  for (const { studentId, stageId } of pairs.toSorted((a, b) =>
    `${a.studentId}:${a.stageId}` < `${b.studentId}:${b.stageId}` ? -1 : 1,
  )) {
    await refreshSkillResults(tx, studentId, stageId);
  }
}

export type { SkillKey };
