import { z } from "zod";
import { isImprovementComplete, INDICATORS_PER_SKILL } from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStudentClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import { UAS_ITEMS } from "@/server/seed/content";
import { getWritableClass } from "./classes";
import { httpUrl } from "./http-url";
import { getActiveTeam } from "./team-access";

export const improvementSchema = z.object({
  id: z.string().min(1),
  action: z.string().trim().min(10).max(1000),
  meetingId: z.string().min(1),
});
export const uasSchema = z.object({
  classId: z.string().min(1),
  reflection: z.string().trim().max(6000),
  externalUrl: httpUrl,
  items: z.array(z.object({ id: z.string(), isComplete: z.boolean(), note: z.string().trim().max(500) })).max(20),
});

const toNumber = (value: { toString(): string } | null) => (value === null ? null : Number(value));

/** Satu penilai saja dapat ditebak orangnya, jadi angkanya ditahan sampai ada rekan lain atau hasilnya final. */
const isTraceableResult = (result: { status: string; peerCount: number } | undefined) =>
  result?.status === "PROVISIONAL" && result.peerCount < 2;

export async function getPortfolio(db: Db, user: CurrentUser, classId: string) {
  await getStudentClass(db, user, classId);
  const [stages, skills, results, scores, actions, team, meetings] = await Promise.all([
    db.stage.findMany({ where: { classId }, orderBy: { number: "asc" } }),
    db.skill.findMany({
      orderBy: { order: "asc" },
      include: { levels: { orderBy: { score: "asc" } }, stageFocus: { orderBy: { stageNumber: "asc" } } },
    }),
    db.skillStageResult.findMany({ where: { studentId: user.id, stage: { classId } } }),
    db.skillScore.findMany({
      where: { studentId: user.id, source: "LECTURER", stage: { classId } },
      include: { indicator: true },
    }),
    db.improvementAction.findMany({
      where: { studentId: user.id, stage: { classId } },
      include: { stage: true, skill: true },
      orderBy: [{ stage: { number: "desc" } }, { skill: { order: "asc" } }],
    }),
    getActiveTeam(db, user, classId),
    db.meeting.findMany({ where: { classId }, orderBy: { number: "asc" } }),
  ]);

  const revisions = team
    ? await db.revisionEntry.findMany({
        where: { work: { teamId: team.id } },
        orderBy: { createdAt: "desc" },
        include: { work: { include: { stage: true } } },
      })
    : [];

  return {
    skills: skills.map((skill) => ({
      key: skill.key,
      name: skill.name,
      levels: skill.levels.map(({ score, label, descriptor }) => ({ score, label, descriptor })),
      stages: stages.map((stage) => {
        const result = results.find((row) => row.stageId === stage.id && row.skillKey === skill.key);
        const isTraceable = isTraceableResult(result);
        const focus = skill.stageFocus.find((item) => item.stageNumber === stage.number);
        return {
          number: stage.number,
          name: stage.name,
          target: Number(stage.target),
          status: result?.status ?? null,
          final: isTraceable ? null : toNumber(result?.finalScore ?? null),
          lecturer: toNumber(result?.lecturerAvg ?? null),
          peer: isTraceable ? null : toNumber(result?.peerAvg ?? null),
          self: toNumber(result?.selfAvg ?? null),
          metTarget: isTraceable ? null : (result?.metTarget ?? null),
          isFinalizedByLecturer: result?.finalizedAt != null,
          performance: focus?.performance ?? null,
          indicators: scores
            .filter((row) => row.stageId === stage.id && row.indicator.skillKey === skill.key)
            .sort((a, b) => a.indicator.order - b.indicator.order)
            .slice(0, INDICATORS_PER_SKILL)
            .map((row) => ({ name: row.indicator.name, score: row.score })),
        };
      }),
    })),
    revisions: revisions.map((entry) => ({
      id: entry.id,
      stage: `Tahap ${entry.work.stage.number}`,
      source: entry.source === "LECTURER" ? "Dosen" : "Guru mitra",
      feedback: entry.feedback,
      decision: entry.decision,
      reason: entry.reason,
    })),
    improvements: actions
      .filter((action) => {
        const result = results.find((row) => row.stageId === action.stageId && row.skillKey === action.skillKey);
        return action.requestNote || action.submittedAt || result?.metTarget === false;
      })
      .map((action) => {
        const result = results.find((row) => row.stageId === action.stageId && row.skillKey === action.skillKey);
        return {
          id: action.id,
          skillKey: action.skillKey,
          skill: action.skill.name,
          stageNumber: action.stage.number,
          score: isTraceableResult(result) ? null : toNumber(result?.finalScore ?? null),
          target: Number(action.stage.target),
          requestNote: action.requestNote,
          action: action.action,
          visibleAt: action.visibleAt,
          submittedAt: action.submittedAt,
        };
      }),
    meetings: meetings.map(({ id, number, shortTitle, startsAt }) => ({ id, number, shortTitle, startsAt })),
    hasTeam: team !== null,
  };
}
export type PortfolioView = Awaited<ReturnType<typeof getPortfolio>>;
export type SkillView = PortfolioView["skills"][number];
export type ImprovementView = PortfolioView["improvements"][number];

export const visibleAtLabel = (meeting: { number: number; shortTitle: string }) =>
  `Pertemuan ${meeting.number}: ${meeting.shortTitle}`;

export async function saveImprovement(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof improvementSchema>,
  now = new Date(),
) {
  const row = await db.improvementAction.findFirst({
    where: { id: input.id, studentId: user.id },
    include: { stage: true },
  });
  if (!row) throw new AccessError(404, "Tindakan perbaikan tidak ditemukan.");
  await getWritableClass(db, user, row.stage.classId);
  const meeting = await db.meeting.findFirst({ where: { id: input.meetingId, classId: row.stage.classId } });
  if (!meeting) throw new AccessError(422, "Pilih pertemuan tempat perbaikan akan terlihat.");
  const visibleAt = visibleAtLabel(meeting);
  if (!isImprovementComplete({ action: input.action, visibleAt })) {
    throw new AccessError(422, "Tulis tindakan dan kapan hasilnya terlihat.");
  }
  await db.improvementAction.update({
    where: { id: row.id },
    data: { action: input.action, visibleAt, submittedAt: now },
  });
}

// ───────────────────────── Portofolio UAS ─────────────────────────

export function isUasLocked(portfolio: { submittedAt: Date | null; reopenedAt: Date | null }): boolean {
  if (!portfolio.submittedAt) return false;
  return !(portfolio.reopenedAt && portfolio.reopenedAt > portfolio.submittedAt);
}

async function ensureUas(db: Db | Tx, user: CurrentUser, classId: string) {
  const key = { classId_studentId: { classId, studentId: user.id } };
  const include = { items: { orderBy: { order: "asc" as const } } };
  const existing = await db.uasPortfolio.findUnique({ where: key, include });
  if (existing) return existing;
  await db.uasPortfolio.createMany({ data: { classId, studentId: user.id }, skipDuplicates: true });
  const created = await db.uasPortfolio.findUniqueOrThrow({ where: key });
  await db.uasPortfolioItem.createMany({
    data: UAS_ITEMS.map((title, i) => ({ portfolioId: created.id, order: i + 1, title })),
    skipDuplicates: true,
  });
  return db.uasPortfolio.findUniqueOrThrow({ where: key, include });
}

export async function getUas(db: Db, user: CurrentUser, classId: string) {
  await getStudentClass(db, user, classId);
  const portfolio = await ensureUas(db, user, classId);
  return {
    classId,
    reflection: portfolio.reflection ?? "",
    externalUrl: portfolio.externalUrl ?? "",
    submittedAt: portfolio.submittedAt,
    isLocked: isUasLocked(portfolio),
    wasReopened: portfolio.reopenedAt !== null && !isUasLocked(portfolio),
    items: portfolio.items.map(({ id, title, note, isComplete }) => ({ id, title, note: note ?? "", isComplete })),
  };
}
export type UasView = Awaited<ReturnType<typeof getUas>>;

/** Simpan draf, atau kumpulkan sekaligus. Setelah dikumpulkan semua perubahan ditolak. */
export async function saveUas(
  db: Db,
  user: CurrentUser,
  input: z.infer<typeof uasSchema>,
  options: { submit: boolean; now?: Date },
) {
  await getWritableClass(db, user, input.classId);
  await db.$transaction(async (tx) => {
    const { id } = await ensureUas(tx, user, input.classId);
    await tx.$executeRaw`SELECT 1 FROM "UasPortfolio" WHERE id = ${id} FOR UPDATE`;
    const portfolio = await tx.uasPortfolio.findUniqueOrThrow({ where: { id }, include: { items: true } });
    if (isUasLocked(portfolio)) {
      throw new AccessError(409, "Portofolio sudah dikumpulkan dan hanya dapat dibaca sampai Dosen membukanya kembali.");
    }
    for (const item of input.items) {
      if (!portfolio.items.some((row) => row.id === item.id)) {
        throw new AccessError(422, "Butir portofolio tidak dikenal.");
      }
      await tx.uasPortfolioItem.update({
        where: { id: item.id },
        data: { isComplete: item.isComplete, note: item.note || null },
      });
    }
    if (options.submit) {
      const unfinished = await tx.uasPortfolioItem.findMany({
        where: { portfolioId: id, isComplete: false },
        orderBy: { order: "asc" },
      });
      if (unfinished.length > 0) {
        throw new AccessError(422, `Belum lengkap: ${unfinished.map((item) => item.title).join(", ")}.`);
      }
      if (!input.reflection) throw new AccessError(422, "Tulis refleksi sebelum mengumpulkan portofolio.");
    }
    await tx.uasPortfolio.update({
      where: { id },
      data: {
        reflection: input.reflection || null,
        externalUrl: input.externalUrl || null,
        ...(options.submit ? { submittedAt: options.now ?? new Date() } : {}),
      },
    });
  });
}
