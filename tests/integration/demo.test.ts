import { afterAll, beforeAll, expect, it } from "vitest";
import { createDb, type Db } from "@/server/db";
import { demoAccountOf } from "@/server/demo/persona";
import { seedCurriculum } from "@/server/seed/curriculum";
import { DEMO_EMAILS, DEMO_TEACHER_TOKEN, hashToken, resetDemo } from "@/server/seed/demo";
import { getValidationSheet } from "@/server/validation/sheet";
import { TABLES } from "@/server/edge/schema";
import { submitValidation } from "@/server/validation/submit";

let db: Db;
beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  await resetDemo(db);
});
afterAll(() => db.$disconnect());

/** Seluruh isi setiap tabel, kecuali baris yang tergantung pada kelas atau akun sandbox. */
async function realRows() {
  const dump: Record<string, string[]> = {};
  for (const name of Object.keys(TABLES)) {
    const rows = await db.$queryRawUnsafe<unknown[]>(`SELECT * FROM "${name}"`);
    dump[name] = rows.map((row) => JSON.stringify(row)).sort();
  }
  return dump;
}

it("mengatur ulang Demo tanpa mengubah satu pun baris nyata", async () => {
  // Kelas nyata lengkap: kurikulum, tim, produk, undangan, validasi, skor, dan cerita.
  const lecturer = await db.user.create({ data: { name: "Dosen", email: "dosen@kampus.test", role: "LECTURER" } });
  const student = await db.user.create({ data: { name: "Mhs", email: "mhs@kampus.test" } });
  const classroom = await db.classroom.create({
    data: {
      name: "Nyata",
      courseName: "Mata kuliah",
      semester: "Ganjil",
      joinCode: "NYATA1",
      lecturers: { create: { userId: lecturer.id } },
      enrollments: { create: { userId: student.id } },
    },
  });
  await seedCurriculum(db, classroom.id);
  const stage = await db.stage.findFirstOrThrow({ where: { classId: classroom.id, number: 1 } });
  const team = await db.team.create({
    data: { classId: classroom.id, number: 1, name: "Tim Nyata", members: { create: { userId: student.id } } },
  });
  const work = await db.teamStageWork.create({
    data: {
      teamId: team.id,
      stageId: stage.id,
      invites: {
        create: {
          tokenHash: hashToken("token-kelas-nyata"),
          teacherName: "Guru Nyata",
          expiresAt: new Date(Date.now() + 86_400_000),
        },
      },
    },
  });
  const aspects = await db.validationAspect.findMany();
  await submitValidation(db, "token-kelas-nyata", {
    scores: aspects.map((aspect) => ({ aspectId: aspect.id, score: 4, suggestion: "Bagus." })),
    hasHazard: false,
  });
  const indicator = await db.skillIndicator.findFirstOrThrow();
  await db.skillIndicator.update({ where: { id: indicator.id }, data: { name: "Suntingan koordinator" } });
  await db.skillScore.create({
    data: {
      studentId: student.id,
      stageId: stage.id,
      indicatorId: indicator.id,
      assessorId: lecturer.id,
      source: "LECTURER",
      score: 3,
    },
  });
  await db.story.create({
    data: { name: "A", institution: "B", email: "a@b.test", role: "Guru", context: "C", body: "D" },
  });

  // Baris yang ada ketika sandbox kosong adalah seluruh data nyata.
  await db.classroom.deleteMany({ where: { isDemoSandbox: true } });
  await db.story.deleteMany({ where: { isDemoSandbox: true } });
  await db.user.deleteMany({ where: { isDemoSandbox: true } });
  const before = await realRows();
  expect(before.TeacherInvite).toHaveLength(1);

  await resetDemo(db);
  await submitValidation(db, DEMO_TEACHER_TOKEN, {
    scores: aspects.map((aspect) => ({ aspectId: aspect.id, score: 4 })),
    hasHazard: true,
    hazardNote: "Uji",
  });
  await resetDemo(db);

  const after = await realRows();
  for (const [table, rows] of Object.entries(before)) {
    const present = new Set(after[table]);
    expect(rows.filter((row) => !present.has(row)), table).toEqual([]);
  }
  expect((await db.teamStageWork.findUniqueOrThrow({ where: { id: work.id } })).status).toBe("DRAFT");
});

it("membuka lagi lembar Guru Mitra setelah data diatur ulang", async () => {
  const aspects = await db.validationAspect.findMany();
  await submitValidation(db, DEMO_TEACHER_TOKEN, {
    scores: aspects.map((aspect) => ({ aspectId: aspect.id, score: 3 })),
    hasHazard: false,
  });
  const used = await getValidationSheet(db, DEMO_TEACHER_TOKEN);
  expect(used?.receipt).not.toBeNull();
  await resetDemo(db);
  const fresh = await getValidationSheet(db, DEMO_TEACHER_TOKEN);
  expect(fresh?.receipt).toBeNull();
  // Id undangan baru membuat draf lama di browser penguji tidak terpakai lagi.
  expect(fresh?.inviteId).not.toBe(used?.inviteId);
});

it("mengenali peran demo hanya pada akun sandbox", async () => {
  const user = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.lecturer } });
  expect(demoAccountOf(user)).toBe("lecturer");
  expect(demoAccountOf({ email: DEMO_EMAILS.lecturer, isDemoSandbox: false })).toBeNull();
  expect(demoAccountOf(null)).toBeNull();
});
