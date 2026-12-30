import { computeSkillResult, INDICATORS_PER_SKILL, type SkillResult } from "@/lib/pedagogy-rules";
import type { SkillKey } from "@/generated/prisma/client";
import type { Tx } from "./db";

/**
 * Hitung ulang dan simpan hasil 4C satu mahasiswa pada satu tahap. Dipanggil,
 * di transaksi yang sama, setelah skor Dosen, sejawat, atau diri berubah,
 * setelah "Tetapkan Skor Akhir", dan setelah susunan tim berubah.
 */
export async function refreshSkillResults(db: Tx, studentId: string, stageId: string) {
  // Dua rekan yang mengirim nilai bersamaan dihitung bergiliran.
  await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${studentId}:${stageId}`}))`;
  const stage = await db.stage.findUniqueOrThrow({ where: { id: stageId } });
  const skills = await db.skill.findMany({ include: { indicators: { orderBy: { order: "asc" } } } });
  const scores = await db.skillScore.findMany({ where: { studentId, stageId } });
  const stored = await db.skillStageResult.findMany({ where: { studentId, stageId } });
  const membership = await db.teamMembership.findFirst({
    where: { userId: studentId, leftAt: null, team: { class: { stages: { some: { id: stageId } } } } },
    include: { team: { include: { members: { where: { leftAt: null } } } } },
  });
  const expectedPeers = Math.max(0, (membership?.team.members.length ?? 1) - 1);
  const results = new Map<SkillKey, SkillResult>();

  for (const skill of skills) {
    const finalizedAt = stored.find((result) => result.skillKey === skill.key)?.finalizedAt ?? null;
    /** Hanya lembar yang kelima indikatornya terisi yang ikut dihitung. */
    const sheets = (source: "LECTURER" | "PEER" | "SELF") => {
      const own = scores.filter(
        (score) =>
          score.source === source &&
          // "Tetapkan Skor Akhir" menutup masukan sejawat. Nilai yang datang
          // sesudahnya tetap tersimpan, tetapi tidak menggeser skor akhir.
          (source !== "PEER" || finalizedAt === null || score.createdAt <= finalizedAt),
      );
      return [...new Set(own.map((score) => score.assessorId))]
        .map((assessorId) =>
          skill.indicators.flatMap(
            (indicator) =>
              own.find((score) => score.assessorId === assessorId && score.indicatorId === indicator.id)?.score ?? [],
          ),
        )
        .filter((sheet) => sheet.length === INDICATORS_PER_SKILL);
    };
    const result = computeSkillResult({
      lecturer: sheets("LECTURER")[0] ?? null,
      peers: sheets("PEER"),
      self: sheets("SELF")[0] ?? null,
      expectedPeers,
      target: Number(stage.target),
      overridden: finalizedAt !== null,
    });
    results.set(skill.key, result);
    const data = {
      lecturerAvg: result.lecturerAvg,
      peerAvg: result.peerAvg,
      selfAvg: result.selfAvg,
      finalScore: result.finalScore,
      peerCount: result.peerCount,
      status: result.status,
      metTarget: result.metTarget,
    };
    await db.skillStageResult.upsert({
      where: { studentId_stageId_skillKey: { studentId, stageId, skillKey: skill.key } },
      create: { studentId, stageId, skillKey: skill.key, ...data },
      update: data,
    });
    // Skor di bawah target langsung meminta Tindakan Perbaikan di Portofolio.
    if (result.needsSupport) {
      await db.improvementAction.upsert({
        where: { studentId_stageId_skillKey: { studentId, stageId, skillKey: skill.key } },
        create: { studentId, stageId, skillKey: skill.key },
        update: {},
      });
    }
  }
  return results;
}
