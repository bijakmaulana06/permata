import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db";
import { DEMO_TEACHER_TOKEN, hashToken, resetDemo } from "@/server/seed/demo";
import type { Storage } from "@/server/storage";
import { getInviteFileUrl, getValidationSheet } from "@/server/validation/sheet";
import { submitValidation, type ValidationInput } from "@/server/validation/submit";

let db: Db;
beforeAll(() => {
  db = createDb(process.env.TEST_DATABASE_URL);
});
afterAll(() => db.$disconnect());
beforeEach(() => resetDemo(db));

const TOKEN = DEMO_TEACHER_TOKEN;
const DAY = 86_400_000;

async function fill(score: number, extra: Partial<ValidationInput> = {}): Promise<ValidationInput> {
  const aspects = await db.validationAspect.findMany({ orderBy: { order: "asc" } });
  return { scores: aspects.map((aspect) => ({ aspectId: aspect.id, score })), hasHazard: false, ...extra };
}
const invite = () => db.teacherInvite.findUniqueOrThrow({ where: { tokenHash: hashToken(TOKEN) } });
const workOf = async () => db.teamStageWork.findUniqueOrThrow({ where: { id: (await invite()).workId } });

describe("kiriman validasi Guru Mitra", () => {
  it("menerapkan veto pada skor sempurna bila ada bahaya", async () => {
    const result = await submitValidation(
      db,
      TOKEN,
      await fill(4, { hasHazard: true, hazardNote: "Gunting tajam dipakai tanpa pendamping." }),
    );
    expect(result).toMatchObject({ total: 28, percent: 100, category: "HAZARD_VETO", vetoed: true });
    expect((await workOf()).status).toBe("EMERGENCY_REVISION");

    const revisions = await db.revisionEntry.findMany({ where: { workId: (await invite()).workId } });
    expect(revisions).toHaveLength(1);
    expect(revisions[0]).toMatchObject({ source: "PARTNER_TEACHER", decision: null });
    expect(revisions[0].feedback).toContain("Gunting tajam");
  });

  it("menyimpan skor, saran, dan memberi tahu tim serta dosen", async () => {
    const before = await db.notification.count();
    const input = await fill(3);
    input.scores[3].suggestion = "  Sederhanakan petunjuk.  ";
    const result = await submitValidation(db, TOKEN, input);
    expect(result).toMatchObject({ total: 21, percent: 75, category: "FEASIBLE_MINOR" });
    expect((await workOf()).status).toBe("DRAFT");

    const work = await db.teamStageWork.findUniqueOrThrow({
      where: { id: (await invite()).workId },
      include: {
        revisions: true,
        team: { include: { members: { where: { leftAt: null } }, class: { include: { lecturers: true } } } },
      },
    });
    expect(work.revisions.map((row) => row.feedback)).toEqual([expect.stringMatching(/: Sederhanakan petunjuk\.$/)]);
    expect((await db.notification.count()) - before).toBe(
      work.team.members.length + work.team.class.lecturers.length,
    );

    const sheet = await getValidationSheet(db, TOKEN);
    expect(sheet?.receipt).toMatchObject({ total: 21, percent: 75, category: "FEASIBLE_MINOR", hazardNote: null });
    expect(sheet?.receipt?.scores).toHaveLength(7);
  });

  it("mewajibkan ketujuh aspek dan penjelasan bahaya tanpa menulis apa pun", async () => {
    const full = await fill(4);
    const seven = full.scores;
    await expect(submitValidation(db, TOKEN, { ...full, scores: seven.slice(0, 6) })).rejects.toMatchObject({
      status: 422,
    });
    const twice = [...seven.slice(0, 6), seven[0]];
    await expect(submitValidation(db, TOKEN, { ...full, scores: twice })).rejects.toMatchObject({ status: 422 });
    const foreign = [...seven.slice(0, 6), { aspectId: "bukan-aspek", score: 4 }];
    await expect(submitValidation(db, TOKEN, { ...full, scores: foreign })).rejects.toMatchObject({ status: 422 });
    await expect(
      submitValidation(db, TOKEN, { ...full, scores: seven.map((row) => ({ ...row, score: 5 })) }),
    ).rejects.toThrow();
    await expect(submitValidation(db, TOKEN, { ...full, hasHazard: true, hazardNote: "  " })).rejects.toMatchObject({
      status: 422,
    });
    expect(await db.productValidation.count({ where: { kind: "PARTNER_TEACHER" } })).toBe(0);
  });

  it("menerima tepat satu dari lima kiriman bersamaan", async () => {
    const input = await fill(3);
    input.scores[0].suggestion = "Satu saran.";
    const outcomes = await Promise.allSettled(Array.from({ length: 5 }, () => submitValidation(db, TOKEN, input)));
    expect(outcomes.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    for (const item of outcomes) if (item.status === "rejected") expect(item.reason).toMatchObject({ status: 409 });
    expect(await db.productValidation.count({ where: { kind: "PARTNER_TEACHER" } })).toBe(1);
    expect(await db.revisionEntry.count({ where: { workId: (await invite()).workId } })).toBe(1);
  });

  it("melayani dua undangan untuk produk yang sama secara bersamaan", async () => {
    const first = await invite();
    await db.teacherInvite.create({
      data: {
        workId: first.workId,
        tokenHash: hashToken("token-guru-kedua"),
        teacherName: "Pak Contoh",
        expiresAt: new Date(Date.now() + DAY),
      },
    });
    const input = await fill(4);
    const hazard = { ...input, hasHazard: true, hazardNote: "Bahan mudah terbakar." };
    await Promise.all([submitValidation(db, TOKEN, hazard), submitValidation(db, "token-guru-kedua", input)]);
    expect((await workOf()).status).toBe("EMERGENCY_REVISION");
  });
});

describe("tautan undangan", () => {
  it("memperlakukan tautan salah, kedaluwarsa, dan dicabut dengan jawaban yang sama", async () => {
    const input = await fill(3);
    const answers: unknown[] = [];
    const attempt = async (token: string) => {
      expect(await getValidationSheet(db, token)).toBeNull();
      answers.push(await submitValidation(db, token, input).catch((error) => [error.status, error.message]));
    };
    await attempt("token-yang-tidak-ada");
    await db.teacherInvite.update({ where: { id: (await invite()).id }, data: { expiresAt: new Date(0) } });
    await attempt(TOKEN);
    await db.teacherInvite.update({
      where: { id: (await invite()).id },
      data: { expiresAt: new Date(Date.now() + DAY), revokedAt: new Date() },
    });
    await attempt(TOKEN);
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    expect(await db.productValidation.count({ where: { kind: "PARTNER_TEACHER" } })).toBe(0);
  });

  it("menolak token demo yang menunjuk produk kelas nyata", async () => {
    await db.classroom.updateMany({ data: { isDemoSandbox: false } });
    expect(await getValidationSheet(db, TOKEN)).toBeNull();
    await db.classroom.updateMany({ data: { isDemoSandbox: true } });
  });

  it("tidak memuat nama mahasiswa atau tautan berbahaya", async () => {
    const { workId } = await invite();
    await db.teamStageWork.update({ where: { id: workId }, data: { externalUrl: "javascript:alert(1)" } });
    const sheet = await getValidationSheet(db, TOKEN);
    expect(sheet?.externalUrl).toBeNull();
    const text = JSON.stringify(sheet);
    const members = await db.teamMembership.findMany({
      where: { team: { works: { some: { id: workId } } } },
      include: { user: true },
    });
    expect(members.length).toBeGreaterThan(0);
    for (const { user } of members) {
      expect(text).not.toContain(`"${user.name}"`);
      expect(text).not.toContain(user.email);
      expect(text).not.toContain(user.id);
    }
  });

  it("hanya membuka berkas selesai milik produk undangan", async () => {
    const { workId } = await invite();
    const other = await db.teamStageWork.findFirstOrThrow({ where: { id: { not: workId } } });
    const make = (owner: string, objectKey: string, status: "READY" | "UPLOADING") =>
      db.workFile.create({
        data: { workId: owner, objectKey, status, fileName: "a.pdf", contentType: "application/pdf", sizeBytes: 1, partSize: 1 },
      });
    const own = await make(workId, "own", "READY");
    const pending = await make(workId, "pending", "UPLOADING");
    const foreign = await make(other.id, "foreign", "READY");
    const storage = () => ({ signDownload: async (key: string) => `signed:${key}` }) as unknown as Storage;

    expect(await getInviteFileUrl(db, storage, TOKEN, own.id)).toBe("signed:own");
    for (const file of [pending, foreign]) {
      await expect(getInviteFileUrl(db, storage, TOKEN, file.id)).rejects.toMatchObject({ status: 404 });
    }
    await expect(getInviteFileUrl(db, storage, "token-yang-tidak-ada", own.id)).rejects.toMatchObject({ status: 404 });
    expect((await getValidationSheet(db, TOKEN))?.files.map((file) => file.id)).toEqual([own.id]);
  });
});
