import ExcelJS from "exceljs";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/server/access";
import { createDb, type Db } from "@/server/db";
import * as classes from "@/server/lecturer/classes";
import * as evaluation from "@/server/lecturer/evaluation";
import * as exporter from "@/server/lecturer/export";
import * as material from "@/server/lecturer/material";
import { emptyQuestion, mergeDraft, splitDraft, type MaterialDraftInput } from "@/server/lecturer/material-draft";
import * as readiness from "@/server/lecturer/readiness-board";
import * as skills from "@/server/lecturer/skills";
import * as teams from "@/server/lecturer/teams";
import { runReminders } from "@/server/reminder-runner";
import { DEMO_CLASS_CODE, DEMO_EMAILS, hashToken, resetDemo } from "@/server/seed/demo";

let db: Db;
let dosen: CurrentUser;
let demoClass: string;
let real: { dosen: CurrentUser; lain: CurrentUser; admin: CurrentUser; classId: string };
const DAY = 86_400_000;

const pick = { id: true, name: true, email: true, role: true, isDemoSandbox: true } as const;
const makeUser = (email: string, role: CurrentUser["role"]) =>
  db.user.create({ data: { email, name: email.split("@")[0], role }, select: pick });

beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  await resetDemo(db);
  const [own, lain, admin] = [
    await makeUser("dosen@kampus.id", "LECTURER"),
    await makeUser("lain@kampus.id", "LECTURER"),
    await makeUser("koordinator@kampus.id", "COORDINATOR_ADMIN"),
  ];
  const { id } = await classes.createClass(db, own, {
    name: "PGSD Nyata",
    courseName: "Bahan Ajar",
    semester: "Genap 2027",
    firstMeeting: new Date(Date.now() + 3 * DAY),
  });
  real = { dosen: own, lain, admin, classId: id };
});
beforeEach(async () => {
  await resetDemo(db);
  dosen = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.lecturer }, select: pick });
  demoClass = (await db.classroom.findUniqueOrThrow({ where: { joinCode: DEMO_CLASS_CODE } })).id;
});
afterAll(() => db.$disconnect());

const student = (name: string) => db.user.findUniqueOrThrow({ where: { email: `${name}@demo.permata.invalid` } });
const stageOf = (number: number) =>
  db.stage.findUniqueOrThrow({ where: { classId_number: { classId: demoClass, number } } });
const workOf = async (team: number, stage: number) =>
  db.teamStageWork.findFirstOrThrow({ where: { team: { classId: demoClass, number: team }, stage: { number: stage } } });

describe("kelas dan isolasi", () => {
  it("membuat kelas lengkap dengan jadwal mingguan dan kode unik", async () => {
    const settings = await classes.getClassSettings(db, real.dosen, real.classId);
    expect(settings.meetings).toHaveLength(16);
    expect(settings.classroom.joinCode).toMatch(/^[A-Z2-9]{8}$/);
    expect(settings.meetings[1].startsAt!.getTime() - settings.meetings[0].startsAt!.getTime()).toBe(7 * DAY);
    expect(await db.unit.count({ where: { classId: real.classId } })).toBe(12);
  });

  it("menolak Dosen lain, mahasiswa, dan sisi sandbox yang berbeda", async () => {
    const rani = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.student }, select: pick });
    const denied = { status: 404 };
    await expect(readiness.getReadinessBoard(db, real.lain, real.classId)).rejects.toMatchObject(denied);
    await expect(readiness.getReadinessBoard(db, dosen, real.classId)).rejects.toMatchObject(denied);
    await expect(readiness.getReadinessBoard(db, real.admin, demoClass)).rejects.toMatchObject(denied);
    await expect(exporter.buildGradeTables(db, rani, demoClass)).rejects.toMatchObject(denied);
    await expect(skills.getSkillBoard(db, real.lain, real.classId, 1)).rejects.toMatchObject(denied);
    const work = await workOf(6, 2);
    await expect(evaluation.getWorkReview(db, real.admin, demoClass, work.id)).rejects.toMatchObject(denied);
    // Id sah dari kelas lain tidak dapat diselipkan ke kelas sendiri.
    await expect(evaluation.getWorkReview(db, dosen, real.classId, work.id)).rejects.toMatchObject(denied);
    await expect(readiness.getReadinessBoard(db, real.admin, real.classId)).resolves.toBeTruthy();
  });

  it("menolak perubahan pada kelas arsip", async () => {
    await classes.setArchived(db, dosen, demoClass, true);
    await expect(teams.formTeams(db, dosen, demoClass, { teamCount: 7, mode: "ALL" })).rejects.toMatchObject({ status: 409 });
  });

  it("mengundang tanpa menggandakan dan melaporkan email yang gagal", async () => {
    const list = "ani@kampus.id, budi@kampus.id ANI@kampus.id";
    expect((await classes.inviteStudents(db, real.dosen, real.classId, list)).added).toHaveLength(2);
    expect(await classes.inviteStudents(db, real.dosen, real.classId, list)).toMatchObject({ added: [], alreadyInvited: 2 });
    const sendMail = vi.fn(async ({ to }: { to: string }) => {
      if (to.startsWith("budi")) throw new Error("ditolak");
    });
    const result = await classes.mailClassInvites(db, real.dosen, real.classId, ["ani@kampus.id", "budi@kampus.id"], {
      sendMail,
      appUrl: "https://permata.test",
    });
    expect(result).toEqual({ sent: 1, failed: ["budi@kampus.id"] });
    expect(await classes.mailClassInvites(db, dosen, demoClass, ["ani@kampus.id"], { sendMail, appUrl: "https://a.test" })).toEqual({ sent: 0, failed: [] });
    expect(sendMail).toHaveBeenCalledTimes(2);
  });

  it("menggeser jadwal rilis bersama tanggal dan menolak urutan terbalik", async () => {
    const meetings = await db.meeting.findMany({ where: { classId: demoClass }, orderBy: { number: "asc" } });
    const last = meetings[15];
    const startsAt = new Date(last.startsAt!.getTime() + DAY);
    await classes.saveSchedule(db, dosen, demoClass, { meetings: [{ id: last.id, startsAt }] });
    const moved = await db.meeting.findUniqueOrThrow({ where: { id: last.id } });
    expect(moved.opensAt!.getTime() - last.opensAt!.getTime()).toBe(DAY);
    await expect(
      classes.saveSchedule(db, dosen, demoClass, { meetings: [{ id: last.id, startsAt: meetings[3].startsAt }] }),
    ).rejects.toMatchObject({ status: 422 });
  });
});

describe("kesiapan kelas", () => {
  it("menghitung Siap sama dengan data tersimpan", async () => {
    const board = await readiness.getReadinessBoard(db, dosen, demoClass);
    expect(board.meeting.number).toBe(9);
    expect(board.students.filter((row) => row.isReady)).toHaveLength(24);
    expect(board.completion).toEqual({ VIDEO: 31, READING: 28, QUIZ: 26, FORUM: 24 });
    expect(board.questions.some((question) => question.recommended)).toBe(true);
    expect(board.heldTeams.map((team) => team.teamName)).toContain("Tim 6");
  });

  it("mengirim pengingat sekali walau dua Dosen menekan bersamaan", async () => {
    const board = await readiness.getReadinessBoard(db, dosen, demoClass);
    const waiting = board.students.filter((row) => !row.isReady);
    await db.enrollment.updateMany({ where: { classId: demoClass, userId: waiting[0].id }, data: { reminderChoice: "OFF" } });
    const input = { meetingId: board.meeting.id, message: "Ayo selesaikan persiapan sebelum kelas." };
    const results = await Promise.allSettled([1, 2, 3].map(() => readiness.queueLecturerReminder(db, dosen, demoClass, input)));
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    await runReminders(db, { now: new Date(), appUrl: "https://permata.test", sendMail: null });
    const notes = await db.notification.findMany({ where: { body: input.message } });
    expect(notes).toHaveLength(8);
    expect(new Set(notes.map((note) => note.userId)).size).toBe(8);
    const after = await readiness.getReadinessBoard(db, dosen, demoClass);
    expect(after.lastReminder).toMatchObject({ total: 8, sent: 8, failed: 0 });
  });

  it("membatasi rencana pembuka 15 menit dan alur 150 menit", async () => {
    const { meeting, questions, forumPosts, agenda } = await readiness.getReadinessBoard(db, dosen, demoClass);
    const items = [
      { kind: "QUESTION" as const, id: questions[0].questionId, minutes: 8 },
      { kind: "FORUM" as const, id: forumPosts[0].id, minutes: 7 },
    ];
    await readiness.saveOpeningPlan(db, dosen, demoClass, { meetingId: meeting.id, items });
    expect((await readiness.getReadinessBoard(db, dosen, demoClass)).plan.map((item) => item.minutes)).toEqual([8, 7]);
    items[1].minutes = 8;
    await expect(readiness.saveOpeningPlan(db, dosen, demoClass, { meetingId: meeting.id, items })).rejects.toMatchObject({ status: 422 });
    agenda[0].minutes += 5;
    await expect(readiness.saveAgenda(db, dosen, demoClass, { meetingId: meeting.id, items: agenda })).rejects.toMatchObject({ status: 422 });
    agenda[1].minutes -= 5;
    await readiness.saveAgenda(db, dosen, demoClass, { meetingId: meeting.id, items: agenda });
  });
});

const complete = (prompt: string) => ({
  ...emptyQuestion(),
  prompt,
  options: [true, false].map((isCorrect) => ({ id: null, label: `${prompt} ${isCorrect}`, isCorrect, feedback: "Alasan" })),
});

describe("susun materi", () => {
  const open = async (meetingNumber = 8) => (await material.getMeetingMaterial(db, dosen, demoClass, meetingNumber + 1)).unit!;
  const save = (unit: Awaited<ReturnType<typeof open>>, draft: MaterialDraftInput, confirmed = true) =>
    material.saveMaterial(db, dosen, demoClass, { unitId: unit.id, version: unit.version, draft, confirmed });
  const segmentWatches = (unitId: string) =>
    db.segmentWatch.findMany({ where: { segment: { video: { unitId } } }, include: { segment: true } });

  it("membagi segmen tanpa menghapus tontonan atau jawaban, dan meminta konfirmasi", async () => {
    const unit = await open();
    const attempts = await db.quizAttempt.count({ where: { question: { video: { unitId: unit.id } } } });
    const segments = splitDraft(unit.draft.segments, 1);
    segments[2] = { ...segments[2], question: complete("Soal baru") };
    const draft = { ...unit.draft, segments };

    const preview = await save(unit, draft, false);
    expect(preview).toMatchObject({ saved: false, impact: { newQuestions: 1, retiredQuestions: 0 } });
    expect(preview.impact.noLongerReady).toHaveLength(24);
    expect((await open()).version).toBe(unit.version);

    expect((await save(unit, draft)).saved).toBe(true);
    const next = await open();
    expect(next.draft.segments.map((segment) => segment.startSec)).toEqual(segments.map((segment) => segment.startSec));
    expect(await db.quizAttempt.count({ where: { question: { video: { unitId: unit.id } } } })).toBe(attempts);
    const watches = await segmentWatches(unit.id);
    // 31 rekan menonton semuanya. Rani baru menonton segmen 1 dan 2, yang kini terbagi menjadi 3.
    expect(watches).toHaveLength(31 * segments.length + 3);
    expect(watches.every((watch) => watch.completedAt && watch.maxWatchedSec === watch.segment.endSec - watch.segment.startSec)).toBe(true);
    expect(await db.unitReadiness.count({ where: { unitId: unit.id, isReady: true } })).toBe(0);
  });

  it("menggabungkan segmen dengan status Siap dan riwayat percobaan utuh", async () => {
    const unit = await open();
    const attempts = await db.quizAttempt.count({ where: { question: { video: { unitId: unit.id } } } });
    const draft = { ...unit.draft, maxSegmentSec: 900, segments: mergeDraft(unit.draft.segments, 0) };
    const result = await save(unit, draft, false);
    expect(result).toMatchObject({ saved: true, impact: { noLongerReady: [], retiredQuestions: 1 } });
    expect(await db.unitReadiness.count({ where: { unitId: unit.id, isReady: true } })).toBe(24);
    expect(await db.quizAttempt.count({ where: { question: { video: { unitId: unit.id } } } })).toBe(attempts);
    expect((await segmentWatches(unit.id)).filter((watch) => watch.completedAt)).toHaveLength(31 * draft.segments.length + 1);
    const orders = (await db.videoSegment.findMany({ where: { video: { unitId: unit.id } } })).map((segment) => segment.order);
    expect(orders.toSorted()).toEqual(draft.segments.map((_, i) => i + 1));
  });

  it("menolak simpanan basi, pilihan terjawab yang dihapus, dan materi cacat yang terjadwal", async () => {
    const unit = await open();
    await save(unit, { ...unit.draft, title: "Judul baru" });
    await expect(save(unit, unit.draft)).rejects.toMatchObject({ status: 409 });

    const fresh = await open();
    const segments = structuredClone(fresh.draft.segments);
    const answered = await db.quizAttempt.findFirstOrThrow({ where: { question: { id: segments[0].question.id! } } });
    segments[0].question.options = segments[0].question.options.filter((option) => option.id !== answered.optionId);
    if (!segments[0].question.options.some((option) => option.isCorrect)) segments[0].question.options[0].isCorrect = true;
    await expect(save(fresh, { ...fresh.draft, segments })).rejects.toThrow(/sudah pernah dijawab/);
    await expect(save(fresh, { ...fresh.draft, readings: [] })).rejects.toThrow(/sudah dijadwalkan/);
  });

  it("menahan rilis sampai seluruh masalah selesai", async () => {
    const meeting = await db.meeting.findFirstOrThrow({ where: { classId: demoClass, number: 13 } });
    const unit = await open(12);
    await material.setRelease(db, dosen, demoClass, { meetingId: meeting.id, opens: "CLOSE" });
    await save(unit, { ...unit.draft, closing: { ...unit.draft.closing, prompt: "" } });
    await expect(material.setRelease(db, dosen, demoClass, { meetingId: meeting.id, opens: "NOW" })).rejects.toThrow(/belum dapat dibagikan/);
    const broken = await open(12);
    await save(broken, { ...broken.draft, closing: { ...broken.draft.closing, prompt: "Apa simpulannya?" } });
    expect(await material.setRelease(db, dosen, demoClass, { meetingId: meeting.id, opens: "DAYS_5" })).toEqual(
      new Date(meeting.startsAt!.getTime() - 5 * DAY),
    );
  });
});

describe("keterampilan 4C", () => {
  const sheet = async (name: string, stage: number) => {
    const { id } = await student(name);
    return skills.getScoreSheet(db, dosen, demoClass, stage, id);
  };
  const give = (own: Awaited<ReturnType<typeof sheet>>, score: number, version = own.version) =>
    skills.saveLecturerScores(db, dosen, demoClass, {
      stageId: own.stageId,
      studentId: own.student.id,
      version,
      scores: own.skills[0].indicators.map((indicator) => ({ indicatorId: indicator.id, score })),
    });

  it("menghitung 60/40 saat sejawat lengkap", async () => {
    const own = await sheet("rani", 2);
    const before = await db.skillStageResult.findFirstOrThrow({
      where: { studentId: own.student.id, stageId: own.stageId, skillKey: "CRITICAL_THINKING" },
    });
    const result = (await give(own, 4)).get("CRITICAL_THINKING")!;
    expect(result.status).toBe("FINAL");
    expect(result.finalScore).toBeCloseTo(0.6 * 4 + 0.4 * Number(before.peerAvg), 1);
    await expect(give(own, 3)).rejects.toMatchObject({ status: 409 });
  });

  it("menetapkan skor hanya setelah tenggat: sejawat masuk, atau 100% Dosen bila nol", async () => {
    const own = await sheet("rani", 3);
    // Data contoh sudah berisi nilai sejawat; uji ini mulai tanpa satu pun.
    await db.skillScore.deleteMany({ where: { stageId: own.stageId, source: "PEER" } });
    await give(own, 3);
    const input = { stageId: own.stageId, studentId: own.student.id, skillKey: "CRITICAL_THINKING" as const };
    const stage = await stageOf(3);
    const before = new Date(stage.assessmentDueAt!.getTime() - 1);
    const after = new Date(stage.assessmentDueAt!.getTime() + 1);
    await expect(skills.finalizeScores(db, dosen, demoClass, input, before)).rejects.toMatchObject({ status: 409 });
    expect(await skills.finalizeScores(db, dosen, demoClass, input, after)).toBe(1);
    const key = { studentId_stageId_skillKey: { studentId: own.student.id, stageId: own.stageId, skillKey: "CRITICAL_THINKING" as const } };
    const alone = await db.skillStageResult.findUniqueOrThrow({ where: key });
    expect(alone).toMatchObject({ status: "FINAL", finalizedById: dosen.id, finalizedAt: after, metTarget: true });
    expect(Number(alone.finalScore)).toBe(3);

    // Satu dari tiga sejawat sudah menilai: bobot 60/40 tetap dipakai.
    const bagas = await student("bagas");
    const other = await sheet("sinta", 3);
    await db.skillScore.createMany({
      data: other.skills[0].indicators.map((indicator) => ({
        studentId: other.student.id,
        stageId: other.stageId,
        indicatorId: indicator.id,
        assessorId: bagas.id,
        source: "PEER" as const,
        score: 1,
      })),
    });
    expect((await give(other, 3)).get("CRITICAL_THINKING")!.status).toBe("PROVISIONAL");
    await skills.finalizeScores(db, dosen, demoClass, { ...input, studentId: null, skillKey: null }, after);
    const partial = await db.skillStageResult.findUniqueOrThrow({
      where: { studentId_stageId_skillKey: { studentId: other.student.id, stageId: other.stageId, skillKey: "CRITICAL_THINKING" } },
    });
    expect([partial.status, Number(partial.finalScore), partial.metTarget]).toEqual(["FINAL", 2.2, false]);
  });

  it("meminta tindakan perbaikan hanya di bawah target", async () => {
    const [putri, laras] = [await student("putri"), await student("laras")];
    const { id: stageId } = await stageOf(2);
    const base = { stageId, skillKey: "CRITICAL_THINKING" as const, note: "Tulis bukti untuk setiap keputusan." };
    await skills.requestImprovement(db, dosen, demoClass, { ...base, studentId: putri.id });
    expect(await db.notification.count({ where: { userId: putri.id, body: base.note } })).toBe(1);
    await expect(skills.requestImprovement(db, dosen, demoClass, { ...base, studentId: laras.id })).rejects.toMatchObject({ status: 409 });
  });
});

describe("tim", () => {
  it("memindahkan mahasiswa dengan skor pribadi tetap dan riwayat tertutup", async () => {
    const rani = await student("rani");
    const target = await db.team.findFirstOrThrow({ where: { classId: demoClass, number: 5 } });
    const read = () =>
      db.skillStageResult.findMany({
        where: { studentId: rani.id },
        orderBy: [{ stageId: "asc" }, { skillKey: "asc" }],
        select: { lecturerAvg: true, peerAvg: true, finalScore: true, peerCount: true },
      });
    const before = await read();
    const scores = await db.skillScore.count({ where: { studentId: rani.id } });
    await teams.moveStudent(db, dosen, demoClass, { studentId: rani.id, toTeamId: target.id, note: "Jadwal kunjungan berbeda" });
    expect(await read()).toEqual(before);
    expect(await db.skillScore.count({ where: { studentId: rani.id } })).toBe(scores);
    const history = await db.teamMembership.findMany({ where: { userId: rani.id }, orderBy: { joinedAt: "asc" }, include: { team: true } });
    expect(history.map((row) => [row.team.number, row.leftAt !== null])).toEqual([[2, true], [5, false]]);
    expect(history[0]).toMatchObject({ movedById: dosen.id, moveNote: "Jadwal kunjungan berbeda" });
    // Rani adalah ketua Tim 2, jadi jabatan itu kosong sampai Dosen memilih lagi.
    expect((await db.team.findFirstOrThrow({ where: { classId: demoClass, number: 2 } })).leaderId).toBeNull();
    // Tim 5 bertambah satu sejawat, jadi skor lamanya kini sementara.
    const mega = await student("mega");
    expect((await db.skillStageResult.findFirstOrThrow({ where: { studentId: mega.id } })).status).toBe("PROVISIONAL");
  });

  it("dua pemindahan bersamaan menyisakan satu tim aktif", async () => {
    const rani = await student("rani");
    const targets = await db.team.findMany({ where: { classId: demoClass, number: { in: [3, 4] } } });
    await Promise.allSettled(
      targets.map((team) => teams.moveStudent(db, dosen, demoClass, { studentId: rani.id, toTeamId: team.id, note: "Pindah" })),
    );
    expect(await db.teamMembership.count({ where: { userId: rani.id, leftAt: null } })).toBe(1);
  });

  it("membagi acak-seimbang dan memasangkan telaah silang", async () => {
    await teams.formTeams(db, dosen, demoClass, { teamCount: 6, mode: "ALL" });
    const rows = await db.team.findMany({ where: { classId: demoClass }, include: { members: { where: { leftAt: null } } }, orderBy: { number: "asc" } });
    expect(rows.map((team) => team.members.length).toSorted()).toEqual([0, 5, 5, 5, 5, 6, 6]);
    const { id } = await stageOf(3);
    expect(await teams.pairReviews(db, dosen, demoClass, id)).toBe(6);
    const pair = await db.peerReviewPair.findFirstOrThrow({ where: { stageId: id }, include: { reviewerTeam: { include: { members: { where: { leftAt: null } } } } } });
    const author = pair.reviewerTeam.members[0].userId;
    await db.peerReview.create({ data: { pairId: pair.id, authorId: author, praise: "Runtut", suggestion: "Tambah contoh" } });
    await expect(teams.pairReviews(db, dosen, demoClass, id)).rejects.toMatchObject({ status: 409 });
    const board = await teams.getTeamBoard(db, dosen, demoClass);
    expect(board.stages[2].pairs.flatMap((row) => row.reviews)[0].author).not.toBe("Tanpa nama");
  });
});

describe("evaluasi tahap", () => {
  const submit = (id: string) => db.teamStageWork.update({ where: { id }, data: { status: "SUBMITTED", submittedAt: new Date() } });
  const scoresFor = async (stage: number, values: number[]) =>
    (await db.stageIndicator.findMany({ where: { stageNumber: stage }, orderBy: { order: "asc" } })).map((row, i) => ({ indicatorId: row.id, score: values[i] }));

  it("menahan tim dengan skor 1 walau capaian 85%", async () => {
    const work = await workOf(6, 2);
    await submit(work.id);
    const input = { workId: work.id, scores: await scoresFor(2, [4, 4, 4, 4, 1]), note: "" };
    await expect(evaluation.evaluateWork(db, dosen, demoClass, input)).rejects.toMatchObject({ status: 422 });
    const result = await evaluation.evaluateWork(db, dosen, demoClass, { ...input, note: "Perbaiki asesmen di halaman 8." });
    expect(result).toMatchObject({ percent: 85, hasScoreOne: true, passed: false, status: "REVISION_REQUESTED" });
    expect(await db.revisionEntry.count({ where: { workId: work.id, source: "LECTURER" } })).toBe(1);
    expect((await evaluation.getWorkReview(db, dosen, demoClass, work.id)).evaluations.map((row) => row.round)).toEqual([2, 1]);
    expect(await db.notification.count({ where: { body: "Perbaiki asesmen di halaman 8." } })).toBe(4);
  });

  it("hanya menerima satu keputusan untuk satu kiriman", async () => {
    const work = await workOf(6, 2);
    await expect(
      evaluation.evaluateWork(db, dosen, demoClass, { workId: work.id, scores: await scoresFor(2, [3, 3, 3, 3, 3]), note: "" }),
    ).rejects.toMatchObject({ status: 409 });
    await submit(work.id);
    const input = { workId: work.id, scores: await scoresFor(2, [3, 3, 3, 3, 3]), note: "" };
    const results = await Promise.allSettled([1, 2].map(() => evaluation.evaluateWork(db, dosen, demoClass, input)));
    expect(results.map((row) => row.status).toSorted()).toEqual(["fulfilled", "rejected"]);
    expect((await workOf(6, 2)).status).toBe("PASSED");
    expect(await evaluation.requestRevision(db, dosen, demoClass, { workId: work.id, feedback: "Nilai ulang diminta." })).toBe("REVISION_REQUESTED");
  });

  it("menuntaskan bahaya lalu mengembalikan status yang masih berlaku", async () => {
    const hazardOn = (workId: string) =>
      db.productValidation.create({ data: { workId, kind: "PARTNER_TEACHER", percent: 96, category: "HAZARD_VETO", hasHazard: true } });
    const passed = await workOf(3, 2);
    await db.teamStageWork.update({ where: { id: passed.id }, data: { status: "EMERGENCY_REVISION", submittedAt: new Date(0) } });
    const [first, second] = [await hazardOn(passed.id), await hazardOn(passed.id)];
    const close = (workId: string, validationId: string) =>
      evaluation.resolveHazard(db, dosen, demoClass, { workId, validationId, note: "Takaran bahan sudah diperbaiki." });
    expect(await close(passed.id, first.id)).toBe("EMERGENCY_REVISION");
    expect(await close(passed.id, second.id)).toBe("PASSED");
    await expect(close(passed.id, second.id)).rejects.toMatchObject({ status: 409 });

    const waiting = await workOf(6, 2);
    await submit(waiting.id);
    const hazard = await hazardOn(waiting.id);
    const input = { workId: waiting.id, scores: await scoresFor(2, [4, 4, 4, 4, 4]), note: "" };
    await expect(evaluation.evaluateWork(db, dosen, demoClass, input)).rejects.toThrow(/laporan bahaya/);
    await db.teamStageWork.update({ where: { id: waiting.id }, data: { status: "EMERGENCY_REVISION" } });
    expect(await close(waiting.id, hazard.id)).toBe("SUBMITTED");
  });

  it("menyimpan hanya hash token undangan dan tidak pernah mengirimnya ke layar", async () => {
    const work = await workOf(1, 2);
    const sendMail = vi.fn(async () => {});
    const { url } = await evaluation.createTeacherInvite(
      db,
      dosen,
      demoClass,
      { workId: work.id, teacherName: "Bu Sri", school: "", email: "sri@sd.id", days: 14, sendEmail: true },
      { appUrl: "https://permata.test", sendMail },
    );
    const token = url.split("/validasi/")[1];
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    const [invite] = await db.teacherInvite.findMany({ where: { workId: work.id } });
    expect(invite.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(invite)).not.toContain(token);
    // Data demo tidak mengirim email ke alamat nyata.
    expect(sendMail).not.toHaveBeenCalled();
    const view = JSON.stringify(await evaluation.getWorkReview(db, dosen, demoClass, work.id));
    expect(view).not.toContain(invite.tokenHash);
    await evaluation.revokeTeacherInvite(db, dosen, demoClass, { workId: work.id, inviteId: invite.id });
    await expect(evaluation.revokeTeacherInvite(db, dosen, demoClass, { workId: work.id, inviteId: invite.id })).rejects.toMatchObject({ status: 409 });
  });
});

describe("ekspor dan UAS", () => {
  it("mengekspor angka sebagai angka dan menahan rumus dari nama", async () => {
    await db.user.update({ where: { email: "putri@demo.permata.invalid" }, data: { name: '=HYPERLINK("http://jahat.test")' } });
    const { tables } = await exporter.buildGradeTables(db, dosen, demoClass);
    expect(tables[0].rows).toHaveLength(32);
    const csv = exporter.toCsv(tables[0]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://jahat.test"")"`);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await exporter.toXlsx(tables)).buffer);
    const sheet = workbook.getWorksheet("Rekap nilai")!;
    expect(workbook.worksheets).toHaveLength(4);
    expect(typeof sheet.getRow(2).getCell(6).value).toBe("number");
    sheet.eachRow((row) => row.eachCell((cell) => expect(cell.type).not.toBe(ExcelJS.ValueType.Formula)));
  });

  it("membuka kembali portofolio yang sudah dikirim, sekali", async () => {
    const portfolio = await db.uasPortfolio.findFirstOrThrow({ where: { classId: demoClass } });
    await expect(exporter.reopenPortfolio(db, dosen, demoClass, portfolio.id)).rejects.toMatchObject({ status: 409 });
    await db.uasPortfolio.update({ where: { id: portfolio.id }, data: { submittedAt: new Date() } });
    await exporter.reopenPortfolio(db, dosen, demoClass, portfolio.id);
    expect((await db.uasPortfolio.findUniqueOrThrow({ where: { id: portfolio.id } })).submittedAt).toBeNull();
  });
});
