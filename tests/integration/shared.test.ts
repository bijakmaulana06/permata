import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db";
import { getMeetingFacets, refreshUnitReadiness } from "@/server/readiness";
import { DEMO_EMAILS, resetDemo } from "@/server/seed/demo";
import { refreshSkillResults } from "@/server/skill-results";
import { refreshWorkStatus } from "@/server/work-status";

let db: Db;
beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  await resetDemo(db);
});
afterAll(() => db.$disconnect());

describe("layanan hitung ulang", () => {
  it("menghasilkan status Siap yang sama dengan data tersimpan", async () => {
    const rows = await db.unitReadiness.findMany({ where: { unit: { number: { in: [3, 8] } } } });
    for (const row of rows) {
      const next = await db.$transaction((tx) => refreshUnitReadiness(tx, row.userId, row.unitId));
      expect(next.isReady).toBe(row.isReady);
      expect(next.reinforcementSegments).toEqual(row.reinforcementSegments);
    }
  });

  it("menghitung ulang 4C tanpa mengubah hasil yang sudah benar", async () => {
    const before = await db.skillStageResult.findMany({ take: 40, orderBy: [{ studentId: "asc" }, { stageId: "asc" }] });
    for (const row of before) {
      const results = await db.$transaction((tx) => refreshSkillResults(tx, row.studentId, row.stageId));
      const result = results.get(row.skillKey)!;
      expect(result.finalScore).toBe(row.finalScore === null ? null : Number(row.finalScore));
      expect(result.status).toBe(row.status);
    }
  });

  it("memberi 16 faset dengan pertemuan mendatang terkunci", async () => {
    const rani = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.student }, include: { enrollments: true } });
    const facets = await getMeetingFacets(db, rani.id, rani.enrollments[0].classId);
    expect(facets).toHaveLength(16);
    expect(facets[8].status).not.toBe("LOCKED");
    expect(facets[15].status).toBe("LOCKED");
  });

  it("mempertahankan veto bahaya walau Dosen meluluskan", async () => {
    const work = await db.teamStageWork.findFirstOrThrow({ where: { status: "PASSED" } });
    const hazard = await db.productValidation.create({
      data: { workId: work.id, kind: "PARTNER_TEACHER", percent: 100, category: "HAZARD_VETO", hasHazard: true },
    });
    expect(await db.$transaction((tx) => refreshWorkStatus(tx, work.id, true))).toBe("EMERGENCY_REVISION");
    await db.productValidation.update({ where: { id: hazard.id }, data: { hazardResolvedAt: new Date() } });
    expect(await db.$transaction((tx) => refreshWorkStatus(tx, work.id, true))).toBe("PASSED");
  });

  it("tidak menarik kiriman ulang ke revisi darurat karena bahaya lama", async () => {
    const work = await db.teamStageWork.findFirstOrThrow({ where: { status: "PASSED" } });
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
    await db.productValidation.create({
      data: { workId: work.id, kind: "PARTNER_TEACHER", percent: 90, category: "HAZARD_VETO", hasHazard: true, submittedAt: at(-10) },
    });
    await db.teamStageWork.update({ where: { id: work.id }, data: { status: "SUBMITTED", submittedAt: at(-5) } });
    expect(await db.$transaction((tx) => refreshWorkStatus(tx, work.id, null))).toBe("SUBMITTED");
    expect(await db.$transaction((tx) => refreshWorkStatus(tx, work.id, true))).toBe("EMERGENCY_REVISION");
  });

  it("membekukan masukan sejawat setelah Dosen menetapkan skor akhir", async () => {
    const row = await db.skillStageResult.findFirstOrThrow({ where: { status: "FINAL" } });
    const where = { studentId_stageId_skillKey: { studentId: row.studentId, stageId: row.stageId, skillKey: row.skillKey } };
    const scope = { studentId: row.studentId, stageId: row.stageId, source: "PEER" as const, indicator: { skillKey: row.skillKey } };
    await db.skillStageResult.update({ where, data: { finalizedAt: new Date() } });
    const { assessorId } = await db.skillScore.findFirstOrThrow({ where: scope });
    await db.skillScore.updateMany({
      where: { ...scope, assessorId },
      data: { score: 1, createdAt: new Date(Date.now() + 60_000) },
    });
    const results = await db.$transaction((tx) => refreshSkillResults(tx, row.studentId, row.stageId));
    expect(results.get(row.skillKey)!.peerCount).toBe(row.peerCount - 1);
  });
});
