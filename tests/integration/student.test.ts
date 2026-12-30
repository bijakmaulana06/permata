import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/server/access";
import { createDb, type Db } from "@/server/db";
import { seedCurriculum } from "@/server/seed/curriculum";
import { DEMO_CLASS_CODE, DEMO_EMAILS, resetDemo } from "@/server/seed/demo";
import { assessmentSchema, getAssessment, saveAssessment } from "@/server/student/assessment";
import { acceptInvites, joinClass, listStudentClasses, setReminder } from "@/server/student/classes";
import { getHome, getStudentTasks } from "@/server/student/home";
import {
  answerQuestion,
  getUnitByNumber,
  getUnitView,
  markReadingRead,
  reportWatch,
  saveForumQuestion,
  startWatch,
} from "@/server/student/learning";
import { getPortfolio, getUas, saveImprovement, saveUas } from "@/server/student/portfolio";
import {
  addTask,
  fieldSchema,
  getTeamRoom,
  saveAiNote,
  saveReview,
  saveSharedField,
  setTaskDone,
  submitStage,
} from "@/server/student/team";

let db: Db;
let classId: string;
const DAY = 86_400_000;
const now = new Date("2027-02-01T10:00:00+07:00");
const at = (seconds: number) => new Date(now.getTime() + seconds * 1000);
const people = {} as Record<"ani" | "budi" | "cici" | "dodi" | "outsider" | "lecturer", CurrentUser>;
let rani: CurrentUser;

beforeAll(async () => {
  process.env.AUTH_SECRET ??= "rahasia-uji";
  db = createDb(process.env.TEST_DATABASE_URL);
  await resetDemo(db);
  rani = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.student } });
  for (const key of ["ani", "budi", "cici", "dodi", "outsider", "lecturer"] as const) {
    people[key] = await db.user.create({
      data: { name: key, email: `${key}@kampus.test`, role: key === "lecturer" ? "LECTURER" : "STUDENT" },
    });
  }
  const { ani, budi, cici, dodi, lecturer } = people;
  classId = (
    await db.classroom.create({
      data: {
        name: "Kelas Nyata",
        courseName: "Uji",
        semester: "Uji",
        joinCode: "NYATA1",
        lecturers: { create: { userId: lecturer.id } },
        enrollments: { create: [ani, budi, cici, dodi].map((user) => ({ userId: user.id })) },
      },
    })
  ).id;
  // Pertemuan 1 besok; pertemuan 2 dan seterusnya belum dibuka.
  await seedCurriculum(db, classId, { startsAt: (n) => new Date(now.getTime() + DAY + (n - 1) * 7 * DAY) });
  // Tim 1: Ani dan Budi. Tim 2: Cici dan Dodi. Keduanya saling menelaah.
  const teams = [];
  for (const [i, members] of [[ani, budi], [cici, dodi]].entries()) {
    teams.push(
      await db.team.create({
        data: {
          classId,
          number: i + 1,
          name: `Tim ${i + 1}`,
          members: { create: members.map((user) => ({ userId: user.id })) },
        },
      }),
    );
  }
  const stage = await stageOf(1);
  await db.peerReviewPair.createMany({
    data: [
      { stageId: stage.id, reviewerTeamId: teams[0].id, targetTeamId: teams[1].id },
      { stageId: stage.id, reviewerTeamId: teams[1].id, targetTeamId: teams[0].id },
    ],
  });
}, 90_000);
afterAll(() => db?.$disconnect());

const stageOf = (number: number) =>
  db.stage.findUniqueOrThrow({ where: { classId_number: { classId, number } } });

/** Memutar satu segmen dengan jujur: satu laporan setiap 60 detik waktu nyata. */
async function watch(user: CurrentUser, segmentId: string, length: number, from: number) {
  let { token } = await startWatch(db, user, { segmentId }, at(from));
  let completed = false;
  for (let sec = 60; !completed; sec += 60) {
    const report = await reportWatch(db, user, { segmentId, token, positionSec: Math.min(sec, length) }, at(from + sec));
    ({ token, completed } = report);
    if (sec > length + 120) throw new Error("Segmen tidak kunjung selesai.");
  }
}

async function answer(user: CurrentUser, questionId: string, correct: boolean, attemptNo: number, from: number) {
  const option = await db.questionOption.findFirstOrThrow({ where: { questionId, isCorrect: correct } });
  return answerQuestion(db, user, { questionId, optionId: option.id, attemptNo }, at(from));
}

describe("Bergabung ke kelas", () => {
  it("menerima kode kelas nyata dan menyamarkan kode sandbox", async () => {
    await expect(joinClass(db, people.outsider, { code: DEMO_CLASS_CODE })).rejects.toMatchObject({ status: 404 });
    await expect(joinClass(db, rani, { code: "NYATA1" })).rejects.toMatchObject({ status: 404 });
    const guest = await db.user.create({ data: { name: "tamu", email: "tamu@kampus.test" } });
    await joinClass(db, guest, { code: "NYATA1", studentNumber: "123" });
    await joinClass(db, guest, { code: "NYATA1" });
    expect(await listStudentClasses(db, guest)).toHaveLength(1);

    await db.enrollment.updateMany({ where: { userId: guest.id }, data: { isActive: false } });
    await expect(joinClass(db, guest, { code: "NYATA1" })).rejects.toMatchObject({ status: 403 });
    expect(await listStudentClasses(db, guest)).toHaveLength(0);
  });

  it("menerima undangan email tanpa membedakan huruf besar, sekali saja, di lebih dari satu kelas", async () => {
    const guest = await db.user.create({ data: { name: "undangan", email: "undangan@kampus.test" } });
    const second = await db.classroom.create({
      data: { name: "Kelas Kedua", courseName: "Uji", semester: "Uji", joinCode: "NYATA2" },
    });
    const demo = await db.classroom.findFirstOrThrow({ where: { isDemoSandbox: true } });
    await db.classInvite.createMany({
      data: [
        { classId, email: "Undangan@Kampus.test" },
        { classId: second.id, email: "undangan@kampus.test" },
        { classId: demo.id, email: "undangan@kampus.test" },
      ],
    });
    expect(await acceptInvites(db, guest)).toBe(2);
    expect(await acceptInvites(db, guest)).toBe(0);
    expect((await listStudentClasses(db, guest)).map((item) => item.name).sort()).toEqual(["Kelas Kedua", "Kelas Nyata"]);
  });
});

describe("Video dan kuis", () => {
  it("menolak penyelesaian yang lebih cepat daripada waktu nyata", async () => {
    const { ani } = people;
    const [first, second] = (await getUnitByNumber(db, ani, classId, 1, now)).segments;
    const length = first.endSec - first.startSec;
    const start = await startWatch(db, ani, { segmentId: first.id }, at(0));

    const rushed = await reportWatch(db, ani, { segmentId: first.id, token: start.token, positionSec: length }, at(5));
    expect(rushed).toMatchObject({ completed: false, acceptedSec: 5, view: null });
    expect(rushed.waitSec).toBeGreaterThan(100);

    // Banyak laporan beruntun dan token lama tidak menambah kemajuan.
    for (let i = 0; i < 20; i += 1) {
      const again = await startWatch(db, ani, { segmentId: first.id }, at(5));
      await reportWatch(db, ani, { segmentId: first.id, token: again.token, positionSec: length }, at(5));
    }
    const replay = await reportWatch(db, ani, { segmentId: first.id, token: start.token, positionSec: length }, at(6));
    expect(replay.acceptedSec).toBeLessThanOrEqual(6);

    // Meninggalkan tab satu jam tidak menyelesaikan segmen tiga menit.
    const idle = await reportWatch(db, ani, { segmentId: first.id, token: replay.token, positionSec: length }, at(3600));
    expect(idle.completed).toBe(false);

    await expect(startWatch(db, ani, { segmentId: second.id }, at(5))).rejects.toMatchObject({ status: 409 });
    await expect(
      reportWatch(db, people.budi, { segmentId: first.id, token: start.token, positionSec: 1 }, at(6)),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("menahan soal sampai segmen selesai dan tidak pernah mengirim kunci", async () => {
    const { budi } = people;
    const view = await getUnitByNumber(db, budi, classId, 1, now);
    const [segment] = view.segments;
    expect(segment.question).toBeNull();
    expect(view.segments[1].transcript).toEqual([]);
    const question = await db.question.findUniqueOrThrow({ where: { segmentId: segment.id }, include: { options: true } });
    await expect(answer(budi, question.id, true, 1, 0)).rejects.toMatchObject({ status: 409 });

    await watch(budi, segment.id, segment.endSec - segment.startSec, 0);
    const after = await getUnitView(db, budi, view.id, at(300));
    const sent = JSON.stringify(after);
    expect(after.segments[0].question?.options).toHaveLength(question.options.length);
    expect(Object.keys(after.segments[0].question!.options[0]).sort()).toEqual(["id", "label"]);
    for (const option of question.options) expect(sent).not.toContain(option.feedback);
  });

  it("melayani jawaban bersamaan tanpa melampaui tiga percobaan", async () => {
    const { budi } = people;
    const [segment] = (await getUnitByNumber(db, budi, classId, 1, now)).segments;
    const id = segment.question!.id;
    const twins = await Promise.allSettled([answer(budi, id, false, 1, 400), answer(budi, id, false, 1, 400)]);
    expect(twins.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    await Promise.allSettled([2, 2, 3, 3, 3].map((n) => answer(budi, id, false, n, 401)));
    expect(await db.quizAttempt.count({ where: { userId: budi.id, questionId: id } })).toBeLessThanOrEqual(3);
  });

  it("gagal tiga kali membuka segmen berikutnya dan menghasilkan sub-status", async () => {
    const { cici } = people;
    let clock = 0;
    const unit = await getUnitByNumber(db, cici, classId, 1, now);
    for (const segment of unit.segments) {
      const length = segment.endSec - segment.startSec;
      await watch(cici, segment.id, length, clock);
      clock += length + 200;
      const { question } = (await getUnitView(db, cici, unit.id, at(clock))).segments[segment.order - 1];
      if (segment.order === 2) {
        for (const n of [1, 2]) {
          const wrong = await answer(cici, question!.id, false, n, clock);
          expect(wrong).toMatchObject({ isCorrect: false, status: "OPEN", attemptsLeft: 3 - n });
          expect(wrong.feedback.length).toBeGreaterThan(0);
          expect(wrong.view.segments[2].isPlayable).toBe(false);
        }
        const last = await answer(cici, question!.id, false, 3, clock);
        expect(last.status).toBe("NEEDS_GUIDANCE");
        expect(last.view.segments[2].isPlayable).toBe(true);
        await expect(answer(cici, question!.id, true, 3, clock)).rejects.toMatchObject({ status: 409 });
      } else {
        await answer(cici, question!.id, true, 1, clock);
      }
    }
    let view = await getUnitView(db, cici, unit.id, at(clock));
    expect(view.step.kind).toBe("CLOSING");
    view = (await answer(cici, view.closing.question!.id, true, 1, clock)).view;
    expect(view.readiness).toMatchObject({ isReady: false, missing: ["READING", "FORUM"] });

    for (const reading of view.readings) await markReadingRead(db, cici, reading.id, at(clock));
    const post = { unitId: unit.id, body: "Apakah produk cetak dapat disebut inovatif?" };
    await Promise.all([saveForumQuestion(db, cici, post, at(clock)), saveForumQuestion(db, cici, post, at(clock))]);
    expect(await db.forumPost.count({ where: { authorId: cici.id } })).toBe(1);

    view = await getUnitView(db, cici, unit.id, at(clock));
    expect(view.readiness.label).toBe("Siap — Perlu Penguatan Segmen 2");
    const home = await getHome(db, cici, classId, now);
    expect(home.facets[0].status).toBe("NEEDS_GUIDANCE");
    expect(home.tasks.some((task) => task.key === "unit-1")).toBe(false);
  });

  it("menolak unit yang belum dibuka, orang luar, dan akun sandbox", async () => {
    const { ani, outsider } = people;
    const locked = await getUnitByNumber(db, ani, classId, 5, now);
    expect(locked).toMatchObject({ isOpen: false, video: null, readings: [] });
    await expect(startWatch(db, ani, { segmentId: locked.segments[0].id }, now)).rejects.toMatchObject({ status: 403 });
    for (const user of [outsider, rani]) {
      await expect(getUnitView(db, user, locked.id, now)).rejects.toMatchObject({ status: 404 });
      await expect(startWatch(db, user, { segmentId: locked.segments[0].id }, now)).rejects.toMatchObject({ status: 404 });
      await expect(getHome(db, user, classId, now)).rejects.toMatchObject({ status: 404 });
      await expect(getTeamRoom(db, user, classId)).rejects.toMatchObject({ status: 404 });
      await expect(getPortfolio(db, user, classId)).rejects.toMatchObject({ status: 404 });
      await expect(setReminder(db, user, { classId, choice: "OFF" })).rejects.toMatchObject({ status: 404 });
    }
    const demo = await db.classroom.findFirstOrThrow({ where: { isDemoSandbox: true } });
    await expect(getHome(db, ani, demo.id)).rejects.toMatchObject({ status: 404 });
  });

  it("menaruh langkah yang tepat di tugas berikutnya", async () => {
    const [task] = await getStudentTasks(db, people.dodi, classId, now);
    expect(task).toMatchObject({ key: "unit-1", href: "/mahasiswa/belajar/1", title: "Putar segmen 1 dari 4" });
  });
});

async function fillSheet(user: CurrentUser, studentId: string, score = 3) {
  const stage = await stageOf(1);
  const indicators = await db.skillIndicator.findMany();
  return saveAssessment(db, user, {
    stageId: stage.id,
    studentId,
    scores: Object.fromEntries(indicators.map((item) => [item.id, score])),
  });
}

describe("Ruang tim", () => {
  const workId = async (user: CurrentUser) => (await getTeamRoom(db, user, classId))!.work!.id;

  it("membuat ruang kerja sekali dan menahan tahap berikutnya", async () => {
    const [a, b] = await Promise.all([workId(people.ani), workId(people.budi)]);
    expect(a).toBe(b);
    const next = await getTeamRoom(db, people.ani, classId, 2);
    expect(next!.work).toBeNull();
    const stage = await stageOf(2);
    const forced = await db.teamStageWork.create({
      data: { teamId: (await db.team.findFirstOrThrow({ where: { classId, number: 1 } })).id, stageId: stage.id },
    });
    await expect(
      saveSharedField(db, people.ani, { workId: forced.id, field: "tpackContent", value: "x", base: "" }),
    ).rejects.toMatchObject({ status: 409 });
    await db.teamStageWork.delete({ where: { id: forced.id } });
  });

  it("tidak menimpa suntingan rekan dan mencatat riwayat", async () => {
    const { ani, budi } = people;
    const id = await workId(ani);
    const write = (user: CurrentUser, value: string, base: string) =>
      saveSharedField(db, user, { workId: id, field: "tpackContent", value, base });
    const race = await Promise.all([write(ani, "Versi Ani", ""), write(budi, "Versi Budi", "")]);
    expect(race.filter((item) => item.saved)).toHaveLength(1);
    const lost = race.find((item) => !item.saved)!;
    const winner = race.findIndex((item) => item.saved) === 0 ? ani : budi;
    expect(lost).toMatchObject({ saved: false, changedBy: winner.name });
    expect(await db.workEditLog.count({ where: { workId: id, field: "Alasan isi" } })).toBe(1);

    await expect(
      saveSharedField(db, people.cici, { workId: id, field: "tpackContent", value: "x", base: "" }),
    ).rejects.toMatchObject({ status: 404 });
    expect(fieldSchema.safeParse({ workId: id, field: "externalUrl", value: "javascript:alert(1)", base: "" }).success).toBe(false);
  });

  it("hanya pemilik yang mencentang tugasnya", async () => {
    const { ani, budi, cici } = people;
    const id = await workId(ani);
    await expect(addTask(db, ani, { workId: id, title: "Menulis isi", assigneeId: cici.id })).rejects.toMatchObject({ status: 422 });
    await addTask(db, ani, { workId: id, title: "Menulis isi", assigneeId: budi.id });
    const [task] = (await getTeamRoom(db, ani, classId))!.work!.tasks;
    await expect(setTaskDone(db, ani, task.id, true)).rejects.toMatchObject({ status: 403 });
    await expect(setTaskDone(db, cici, task.id, true)).rejects.toMatchObject({ status: 404 });
    await setTaskDone(db, budi, task.id, true);
    expect((await getTeamRoom(db, ani, classId))!.work!.tasks[0].isDone).toBe(true);
  });

  it("menerima penilaian lengkap hanya untuk diri dan rekan aktif", async () => {
    const { ani, budi, cici } = people;
    const stage = await stageOf(1);
    await expect(fillSheet(ani, cici.id)).rejects.toMatchObject({ status: 403 });
    await expect(
      saveAssessment(db, ani, { stageId: stage.id, studentId: budi.id, scores: { satu: 3 } }),
    ).rejects.toMatchObject({ status: 422 });
    expect(assessmentSchema.safeParse({ stageId: "s", studentId: "u", scores: { a: 5 } }).success).toBe(false);
    const later = await stageOf(2);
    await expect(
      saveAssessment(db, ani, { stageId: later.id, studentId: ani.id, scores: {} }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it("menyebut syarat yang kurang beserta orangnya, lalu mengunci setelah dikirim", async () => {
    const { ani, budi } = people;
    const id = await workId(ani);
    const blockers = (await getTeamRoom(db, ani, classId))!.work!.blockers;
    expect(blockers.map((item) => item.text)).toEqual([
      "Alasan keputusan belum ditulis: pedagogi, teknologi.",
      "Catatan penggunaan AI belum ada atau belum lengkap.",
      "Berkas draf atau produk belum diunggah.",
      "Penilaian diri belum lengkap",
      "Penilaian sejawat belum lengkap",
    ]);
    expect(blockers[3].members).toEqual(["ani", "budi"]);
    await expect(submitStage(db, ani, id)).rejects.toMatchObject({ status: 409 });

    for (const field of ["tpackPedagogy", "tpackTechnology"] as const) {
      await saveSharedField(db, ani, { workId: id, field, value: "Alasan yang lengkap", base: "" });
    }
    const note = { tool: "Asisten AI", assistedPart: "Soal", verification: "Dibaca ulang" };
    await saveAiNote(db, budi, { workId: id, note });
    await db.workFile.create({
      data: {
        workId: id, objectKey: "uji/1", fileName: "draf.pdf", contentType: "application/pdf",
        sizeBytes: 10, partSize: 10, status: "READY",
      },
    });
    for (const rater of [ani, budi]) for (const rated of [ani, budi]) {
      if (!(rater === budi && rated === ani)) await fillSheet(rater, rated.id);
    }
    expect((await getTeamRoom(db, ani, classId))!.work!.blockers).toEqual([
      { text: "Penilaian sejawat belum lengkap", members: ["budi"] },
    ]);
    await expect(submitStage(db, ani, id)).rejects.toMatchObject({ status: 409 });
    await fillSheet(budi, ani.id);

    // Dua anggota menekan Kirim bersamaan: satu kiriman saja.
    const sent = await Promise.allSettled([submitStage(db, ani, id), submitStage(db, budi, id)]);
    expect(sent.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    const room = (await getTeamRoom(db, ani, classId))!.work!;
    expect(room).toMatchObject({ status: "SUBMITTED", isEditable: false });
    expect(room.submittedAt).toBeInstanceOf(Date);

    const locked = { status: 409 };
    await expect(saveSharedField(db, ani, { workId: id, field: "tpackContent", value: "baru", base: room.fields.tpackContent })).rejects.toMatchObject(locked);
    await expect(saveAiNote(db, ani, { workId: id, note })).rejects.toMatchObject(locked);
    await expect(setTaskDone(db, budi, room.tasks[0].id, false)).rejects.toMatchObject(locked);
    await expect(fillSheet(ani, budi.id, 1)).rejects.toMatchObject(locked);

    for (const status of ["REVISION_REQUESTED", "EMERGENCY_REVISION"] as const) {
      await db.teamStageWork.update({ where: { id }, data: { status } });
      expect((await getTeamRoom(db, ani, classId))!.work!.isEditable).toBe(true);
    }
    expect((await getStudentTasks(db, ani, classId, now))[0]).toMatchObject({ isUrgent: true });
  });

  it("menyembunyikan identitas penelaah dan penilai sejawat", async () => {
    const { ani, budi, cici, dodi } = people;
    const mine = (await getTeamRoom(db, cici, classId))!.review.giving!;
    const text = { praise: "Kegiatannya dekat dengan siswa.", suggestion: "Ringkas petunjuk di halaman dua." };
    await saveReview(db, cici, { pairId: mine.pairId, ...text });
    await expect(saveReview(db, ani, { pairId: mine.pairId, ...text })).rejects.toMatchObject({ status: 404 });

    const room = (await getTeamRoom(db, ani, classId))!;
    expect(room.review.received).toEqual([text]);
    const received = JSON.stringify(room.review.received);
    for (const secret of [cici.id, "cici", "Tim 2"]) expect(received).not.toContain(secret);

    const stage = await stageOf(1);
    const sheet = await getAssessment(db, budi, classId, stage.number);
    expect(sheet.people.map((person) => person.id)).toEqual([budi.id, ani.id]);
    const portfolio = JSON.stringify(await getPortfolio(db, ani, classId));
    for (const secret of [budi.id, budi.name!, dodi.id]) expect(portfolio).not.toContain(secret);
  });
});

describe("Portofolio", () => {
  it("menahan angka bila baru satu rekan yang menilai", async () => {
    const stage = await db.stage.findFirstOrThrow({ where: { number: 1, class: { isDemoSandbox: true } } });
    const where = { studentId_stageId_skillKey: { studentId: rani.id, stageId: stage.id, skillKey: "CREATIVITY" as const } };
    const before = await db.skillStageResult.findUniqueOrThrow({ where });
    await db.skillStageResult.update({ where, data: { status: "PROVISIONAL", peerCount: 1 } });
    const view = await getPortfolio(db, rani, stage.classId);
    expect(view.skills.find((skill) => skill.key === "CREATIVITY")!.stages[0]).toMatchObject({ final: null, peer: null });
    await db.skillStageResult.update({ where, data: { status: before.status, peerCount: before.peerCount } });
  });

  it("menyimpan tindakan perbaikan hanya untuk pemiliknya", async () => {
    const action = await db.improvementAction.findFirstOrThrow({ where: { student: { isDemoSandbox: true }, submittedAt: null } });
    const owner = await db.user.findUniqueOrThrow({ where: { id: action.studentId } });
    const stage = await db.stage.findUniqueOrThrow({ where: { id: action.stageId } });
    const meeting = await db.meeting.findFirstOrThrow({ where: { classId: stage.classId, number: 10 } });
    const foreign = await db.meeting.findFirstOrThrow({ where: { classId } });
    const input = { id: action.id, action: "Membandingkan dua rancangan sebelum memilih.", meetingId: meeting.id };
    await expect(saveImprovement(db, people.ani, input)).rejects.toMatchObject({ status: 404 });
    await expect(saveImprovement(db, owner, { ...input, meetingId: foreign.id })).rejects.toMatchObject({ status: 422 });
    await saveImprovement(db, owner, input);
    expect(await db.improvementAction.findUniqueOrThrow({ where: { id: action.id } })).toMatchObject({
      visibleAt: "Pertemuan 10: Draf 2: tampilan dan media",
    });
  });

  it("mengunci portofolio UAS setelah dikumpulkan sampai Dosen membukanya", async () => {
    const { ani } = people;
    const view = await getUas(db, ani, classId);
    const draft = { classId, reflection: "Refleksi saya.", externalUrl: "", items: view.items.map((item) => ({ ...item, isComplete: false })) };
    await expect(saveUas(db, ani, draft, { submit: true })).rejects.toMatchObject({ status: 422 });
    const full = { ...draft, items: draft.items.map((item) => ({ ...item, isComplete: true })) };
    await saveUas(db, ani, full, { submit: true, now });
    expect(await getUas(db, ani, classId)).toMatchObject({ isLocked: true, submittedAt: now });
    await expect(saveUas(db, ani, full, { submit: false })).rejects.toMatchObject({ status: 409 });
    await db.uasPortfolio.updateMany({ where: { studentId: ani.id }, data: { reopenedAt: at(60) } });
    await saveUas(db, ani, full, { submit: false });
    expect((await getUas(db, ani, classId)).isLocked).toBe(false);
  });
});
