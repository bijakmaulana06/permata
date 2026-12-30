import { afterAll, beforeAll, expect, it } from "vitest";
import { PermanentError, Uploader, type PutPart, type UploadApi, type UploadSnapshot } from "@/components/mahasiswa/uploader";
import { MiB } from "@/lib/upload-plan";
import type { CurrentUser } from "@/server/access";
import { createDb, type Db } from "@/server/db";
import { seedCurriculum } from "@/server/seed/curriculum";
import { DEMO_EMAILS, resetDemo } from "@/server/seed/demo";
import { createStorage } from "@/server/storage";
import { getTeamRoom } from "@/server/student/team";
import { attachDemoFile, completeUpload, getDownloadUrl, getUploadState, signParts, startUpload } from "@/server/uploads";
import { startFakeS3 } from "./fake-s3";

let db: Db;
let s3: Awaited<ReturnType<typeof startFakeS3>>;
let student: CurrentUser;
let workId: string;
let classId: string;
let api: UploadApi;
let storage: ReturnType<typeof createStorage>;

beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  await resetDemo(db);
  s3 = await startFakeS3();
  storage = createStorage({
    R2_ENDPOINT: s3.endpoint,
    R2_ACCESS_KEY_ID: "uji",
    R2_SECRET_ACCESS_KEY: "uji",
    R2_BUCKET: "uji",
  });
  student = await db.user.create({ data: { name: "Ani", email: "ani@unggah.test", role: "STUDENT" } });
  classId = (
    await db.classroom.create({
      data: {
        name: "Kelas Unggah",
        courseName: "Uji",
        semester: "Uji",
        joinCode: "UNGGAH",
        enrollments: { create: { userId: student.id } },
        teams: { create: { number: 1, name: "Tim 1", members: { create: { userId: student.id } } } },
      },
    })
  ).id;
  await seedCurriculum(db, classId);
  workId = (await getTeamRoom(db, student, classId))!.work!.id;
  const context = { db, storage, user: student };
  api = {
    start: (input) => startUpload(context, input),
    state: (id) => getUploadState(context, id),
    sign: (id, partNumbers) => signParts(context, id, partNumbers),
    complete: (id) => completeUpload(context, id),
  };
}, 60_000);
afterAll(async () => {
  await s3.close();
  await db.$disconnect();
});

const bytes = new Uint8Array(45 * MiB).map((_, i) => (i * 31) % 251);
const makeFile = (size = bytes.length) => new File([bytes.subarray(0, size)], "lkpd.pdf", { type: "application/pdf" });
const send = async (url: string, body: Blob, signal: AbortSignal) => {
  const response = await fetch(url, { method: "PUT", body, signal });
  if (!response.ok) throw new Error("gagal");
};

it("mengunggah dengan jeda, lanjut, lalu lanjut lagi setelah halaman dimuat ulang", async () => {
  let puts = 0;
  let snapshot!: UploadSnapshot;
  let uploader!: Uploader;
  let pauseAfter = 1;
  const put: PutPart = async (url, body, onProgress, signal) => {
    onProgress(body.size / 2);
    await send(url, body, signal);
    puts += 1;
    if (puts === pauseAfter) uploader.pause();
  };
  uploader = new Uploader(makeFile(), api, put, (next) => (snapshot = next));
  await uploader.run(workId);
  expect(snapshot.status).toBe("PAUSED");
  const id = snapshot.id!;
  const left = (await api.state(id)).missingParts.length;
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThan(5);

  // Lanjut di halaman yang sama, lalu jeda lagi bila masih ada sisa.
  pauseAfter = puts + 1;
  await uploader.run(workId);
  expect(snapshot.id).toBe(id);

  // "Muat ulang": pengunggah baru hanya tahu id dan berkas yang dipilih kembali.
  const before = (await api.state(id)).missingParts;
  pauseAfter = Infinity;
  puts = 0;
  let after!: UploadSnapshot;
  uploader = new Uploader(makeFile(), api, put, (next) => (after = next), undefined, id);
  await uploader.run(workId);
  expect(after).toMatchObject({ status: "DONE", sentBytes: bytes.length, id });
  // Hanya bagian yang belum ada yang dikirim ulang.
  expect(puts).toBe(before.length);

  const stored = [...s3.objects.values()].at(-1)!;
  expect(Buffer.compare(stored, Buffer.from(bytes))).toBe(0);
  const files = (await getTeamRoom(db, student, classId))!.work!.files;
  expect(files).toContainEqual(expect.objectContaining({ id, fileName: "lkpd.pdf", isReady: true }));
}, 60_000);

it("mencoba ulang bagian yang gagal, dan menolak berkas berbeda saat melanjutkan", async () => {
  const waits: number[] = [];
  let failures = 2;
  let snapshot!: UploadSnapshot;
  const flaky: PutPart = async (url, body, _progress, signal) => {
    if (failures-- > 0) throw new Error("Koneksi terputus.");
    await send(url, body, signal);
  };
  await new Uploader(makeFile(3 * MiB), api, flaky, (next) => (snapshot = next), async (ms) => void waits.push(ms)).run(workId);
  expect(snapshot.status).toBe("DONE");
  expect(waits).toEqual([1000, 2000]);

  const down: PutPart = async () => {
    throw new PermanentError("ditolak");
  };
  await new Uploader(makeFile(12 * MiB), api, down, (next) => (snapshot = next)).run(workId);
  expect(snapshot).toMatchObject({ status: "FAILED", error: "ditolak" });

  await new Uploader(makeFile(11 * MiB), api, flaky, (next) => (snapshot = next), undefined, snapshot.id).run(workId);
  expect(snapshot.status).toBe("FAILED");
  expect(snapshot.error).toContain("berbeda");
}, 60_000);

it("akun demo memakai berkas contoh, bukan penyimpanan", async () => {
  const rani = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.student } });
  const demoClass = (await db.enrollment.findFirstOrThrow({ where: { userId: rani.id } })).classId;
  const work = (await getTeamRoom(db, rani, demoClass))!.work!;
  await expect(
    startUpload({ db, storage: null as never, user: rani }, { workId: work.id, fileName: "a.pdf", contentType: "application/pdf", sizeBytes: 5 }),
  ).rejects.toMatchObject({ status: 403 });
  await attachDemoFile(db, rani, work.id);
  const after = (await getTeamRoom(db, rani, demoClass))!.work!;
  expect(after.files.some((file) => file.isReady)).toBe(true);
  expect(after.blockers.map((item) => item.text).join()).not.toContain("Berkas");
  // Mahasiswa kelas nyata tidak dapat memakainya.
  await expect(attachDemoFile(db, student, workId)).rejects.toMatchObject({ status: 403 });
});

it("tim penelaah melihat dan mengunduh berkas siap milik tim yang ditelaah, tim lain tidak", async () => {
  const [reviewer, stranger] = await Promise.all(
    ["penelaah", "lain"].map((name) =>
      db.user.create({ data: { name, email: `${name}@unggah.test`, role: "STUDENT", enrollments: { create: { classId } } } }),
    ),
  );
  const [reviewerTeam] = await Promise.all(
    [reviewer, stranger].map((user, i) =>
      db.team.create({ data: { classId, number: i + 2, name: `Tim ${i + 2}`, members: { create: { userId: user.id } } } }),
    ),
  );
  const work = await db.teamStageWork.findUniqueOrThrow({ where: { id: workId } });
  await db.peerReviewPair.create({
    data: { stageId: work.stageId, reviewerTeamId: reviewerTeam.id, targetTeamId: work.teamId },
  });
  const ready = await db.workFile.findMany({ where: { workId, status: "READY" } });
  expect(ready.length).toBeGreaterThan(0);
  // Masih ada unggahan yang belum selesai; penelaah tidak boleh melihatnya.
  expect(await db.workFile.count({ where: { workId, status: "UPLOADING" } })).toBeGreaterThan(0);

  const { giving } = (await getTeamRoom(db, reviewer, classId, 1))!.review;
  expect(giving!.files.map((file) => file.id).sort()).toEqual(ready.map((file) => file.id).sort());
  expect(Object.keys(giving!.files[0]).sort()).toEqual(["fileName", "id", "sizeBytes"]);
  await expect(getDownloadUrl(db, () => storage, reviewer, ready[0].id)).resolves.toContain(s3.endpoint);
  await expect(getDownloadUrl(db, () => storage, stranger, ready[0].id)).rejects.toMatchObject({ status: 404 });
  expect((await getTeamRoom(db, stranger, classId, 1))!.review.giving).toBeNull();
});
