import { z } from "zod";
import { isWorkEditable } from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db } from "@/server/db";
import { refreshSkillResults } from "@/server/skill-results";
import { ensureWork, getActiveTeam, isStageOpen, lockWork, memberName } from "./team-access";

export const assessmentSchema = z.object({
  stageId: z.string().min(1),
  studentId: z.string().min(1),
  scores: z.record(z.string(), z.number().int().min(1).max(4)),
});

/** Lembar penilaian diri dan sejawat milik pengguna sendiri. Isian rekan tidak pernah ikut. */
export async function getAssessment(db: Db, user: CurrentUser, classId: string, stageNumber: number) {
  const stage = await db.stage.findUnique({ where: { classId_number: { classId, number: stageNumber } } });
  const team = await getActiveTeam(db, user, classId);
  if (!stage || !team) throw new AccessError(404, "Penilaian tahap tidak ditemukan.");

  const isOpen = await isStageOpen(db, team.id, classId, stage.number);
  const work = isOpen ? await ensureWork(db, team.id, stage) : null;
  const skills = await db.skill.findMany({
    orderBy: { order: "asc" },
    include: {
      indicators: { orderBy: { order: "asc" } },
      levels: { orderBy: { score: "asc" } },
      stageFocus: { where: { stageNumber } },
    },
  });
  const own = await db.skillScore.findMany({
    where: { stageId: stage.id, assessorId: user.id, source: { in: ["SELF", "PEER"] } },
  });
  const total = skills.reduce((count, skill) => count + skill.indicators.length, 0);

  return {
    stage: { id: stage.id, number: stage.number, name: stage.name },
    isOpen,
    isEditable: work !== null && isWorkEditable(work.status),
    skills: skills.map((skill) => ({
      key: skill.key,
      name: skill.name,
      focus: skill.stageFocus[0]?.performance ?? null,
      levels: skill.levels.map(({ score, label, descriptor }) => ({ score, label, descriptor })),
      indicators: skill.indicators.map(({ id, name, description }) => ({ id, name, description })),
    })),
    // Diri sendiri lebih dulu, lalu rekan aktif.
    people: [...team.members]
      .sort((a, b) => Number(b.userId === user.id) - Number(a.userId === user.id))
      .map((member) => {
        const scores = Object.fromEntries(
          own.filter((row) => row.studentId === member.userId).map((row) => [row.indicatorId, row.score]),
        );
        return {
          id: member.userId,
          name: memberName(member),
          isSelf: member.userId === user.id,
          scores,
          isComplete: Object.keys(scores).length === total,
        };
      }),
  };
}
export type AssessmentView = Awaited<ReturnType<typeof getAssessment>>;

/** Menyimpan satu lembar lengkap: diri sendiri atau satu rekan aktif. */
export async function saveAssessment(db: Db, user: CurrentUser, input: z.infer<typeof assessmentSchema>) {
  const stage = await db.stage.findUnique({ where: { id: input.stageId } });
  const team = stage && (await getActiveTeam(db, user, stage.classId));
  if (!stage || !team) throw new AccessError(404, "Penilaian tahap tidak ditemukan.");
  const work = await ensureWork(db, team.id, stage);

  await db.$transaction(async (tx) => {
    // Kunci yang sama dengan Kirim Tahap, jadi nilai tidak dapat masuk setelah terkunci.
    await lockWork(tx, user, work.id, { editable: true });
    const isMember = await tx.teamMembership.count({
      where: { teamId: team.id, userId: input.studentId, leftAt: null },
    });
    if (isMember === 0) throw new AccessError(403, "Anda hanya dapat menilai diri sendiri dan rekan tim yang aktif.");

    const indicators = await tx.skillIndicator.findMany();
    const isExact =
      Object.keys(input.scores).length === indicators.length && indicators.every((item) => item.id in input.scores);
    if (!isExact) throw new AccessError(422, `Isi skor untuk semua ${indicators.length} indikator.`);

    const source = input.studentId === user.id ? ("SELF" as const) : ("PEER" as const);
    if (source === "PEER") {
      const scope = { studentId: input.studentId, stageId: stage.id };
      const isRevision = await tx.skillScore.count({ where: { ...scope, assessorId: user.id, source } });
      const finalized = await tx.skillStageResult.count({ where: { ...scope, finalizedAt: { not: null } } });
      if (isRevision > 0 && finalized > 0) {
        throw new AccessError(409, "Dosen sudah menetapkan skor akhir, jadi penilaian ini tidak dapat diubah lagi.");
      }
    }
    for (const indicator of indicators) {
      const key = {
        studentId: input.studentId,
        stageId: stage.id,
        indicatorId: indicator.id,
        assessorId: user.id,
        source,
      };
      const score = input.scores[indicator.id];
      await tx.skillScore.upsert({
        where: { studentId_stageId_indicatorId_assessorId_source: key },
        create: { ...key, score },
        update: { score },
      });
    }
    await refreshSkillResults(tx, input.studentId, stage.id);
  });
}
