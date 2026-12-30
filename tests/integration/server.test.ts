import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/server/access";
import { createDb, type Db } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/password";
import { createRateLimiter } from "@/server/rate-limit";
import { runReminders } from "@/server/reminder-runner";
import { seedCurriculum } from "@/server/seed/curriculum";
import { DEMO_EMAILS, resetDemo } from "@/server/seed/demo";
import { createStorage, type Storage } from "@/server/storage";
import { cancelUpload, completeUpload, getDownloadUrl, getUploadState, signParts, startUpload } from "@/server/uploads";
import { MiB } from "@/lib/upload-plan";
import { startFakeS3 } from "./fake-s3";

let db: Db;
let s3: Awaited<ReturnType<typeof startFakeS3>>;
let storage: Storage;

const HOUR = 3_600_000;
const classStart = new Date("2027-02-02T09:00:00+07:00");
const morning = new Date("2027-02-02T06:35:00+07:00");

const real: Record<"ready" | "late" | "off" | "outsider" | "lecturer", CurrentUser> = {} as never;
let realWorkId: string;
let realClassId: string;

beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  s3 = await startFakeS3();
  storage = createStorage({
    R2_ENDPOINT: s3.endpoint,
    R2_ACCESS_KEY_ID: "uji",
    R2_SECRET_ACCESS_KEY: "uji",
    R2_BUCKET: "permata",
  });
  await resetDemo(db);

  // Kelas nyata kecil, dipakai untuk memastikan sandbox benar-benar terpisah.
  for (const [key, role] of [
    ["ready", "STUDENT"],
    ["late", "STUDENT"],
    ["off", "STUDENT"],
    ["outsider", "STUDENT"],
    ["lecturer", "LECTURER"],
  ] as const) {
    real[key] = await db.user.create({ data: { name: key, email: `${key}@kampus.test`, role } });
  }
  const classroom = await db.classroom.create({
    data: {
      name: "Kelas Nyata",
      courseName: "Uji",
      semester: "Uji",
      joinCode: "NYATA1",
      lecturers: { create: { userId: real.lecturer.id } },
      enrollments: {
        create: [
          { userId: real.ready.id, reminderChoice: "MORNING_OF" },
          { userId: real.late.id, reminderChoice: "MORNING_OF" },
          { userId: real.off.id, reminderChoice: "OFF" },
        ],
      },
    },
  });
  realClassId = classroom.id;
  await seedCurriculum(db, classroom.id, {
    startsAt: (n) => new Date(classStart.getTime() + (n - 1) * 7 * 24 * HOUR),
  });
  const unit = await db.unit.findFirstOrThrow({ where: { classId: classroom.id, number: 1 } });
  await db.unitReadiness.create({ data: { userId: real.ready.id, unitId: unit.id, isReady: true } });
  const stage = await db.stage.findFirstOrThrow({ where: { classId: classroom.id, number: 1 } });
  const team = await db.team.create({
    data: { classId: classroom.id, number: 1, name: "Tim 1", members: { create: { userId: real.late.id } } },
  });
  realWorkId = (await db.teamStageWork.create({ data: { teamId: team.id, stageId: stage.id } })).id;
}, 90_000);

afterAll(async () => {
  await db?.$disconnect();
  await s3?.close();
});

describe("Kelas Demo", () => {
  it("memuat kurikulum lengkap dan sebaran kesiapan yang diharapkan", async () => {
    const demo = await db.classroom.findFirstOrThrow({
      where: { isDemoSandbox: true },
      include: { _count: true, units: { include: { readiness: true } } },
    });
    expect(demo._count).toMatchObject({ stages: 4, meetings: 16, units: 12, enrollments: 32, teams: 7 });
    expect(demo.units.find((unit) => unit.number === 8)!.readiness.filter((row) => row.isReady)).toHaveLength(24);
    expect(await db.skillIndicator.count()).toBe(20);
    expect(await db.stageIndicator.count()).toBe(20);
    expect(await db.validationAspect.count()).toBe(7);
  });

  it("reset tidak menyentuh kelas nyata", async () => {
    const snapshot = async () => ({
      users: await db.user.findMany({ where: { isDemoSandbox: false }, orderBy: { id: "asc" } }),
      meetings: await db.meeting.findMany({ where: { classId: realClassId }, orderBy: { id: "asc" } }),
      readiness: await db.unitReadiness.findMany({ where: { unit: { classId: realClassId } } }),
    });
    const before = await snapshot();
    // Dua penguji menekan tombol reset bersamaan.
    await Promise.all([resetDemo(db), resetDemo(db)]);
    expect(await snapshot()).toEqual(before);
    expect(await db.classroom.count({ where: { isDemoSandbox: true } })).toBe(1);
  }, 60_000);
});

describe("Pagar database", () => {
  it("menolak skor di luar 1–4 dan percobaan keempat", async () => {
    const student = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.student } });
    const score = await db.skillScore.findFirstOrThrow({ where: { studentId: student.id } });
    await expect(db.skillScore.update({ where: { id: score.id }, data: { score: 5 } })).rejects.toThrow();
    const attempt = await db.quizAttempt.findFirstOrThrow({ where: { userId: student.id } });
    await expect(db.quizAttempt.update({ where: { id: attempt.id }, data: { attemptNo: 4 } })).rejects.toThrow();
  });
});

describe("Pengingat terjadwal", () => {
  it("hanya mengirim kepada yang belum Siap, satu kali", async () => {
    const sendMail = vi.fn(async () => {});
    const run = () => runReminders(db, { now: morning, appUrl: "https://permata.test", sendMail });
    const [a, b] = await Promise.all([run(), run()]);
    expect(a.queued + b.queued).toBe(1);
    await run();
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({ to: real.late.email, text: expect.stringContaining("https://permata.test/mahasiswa") }),
    );
    expect(await db.notification.count({ where: { userId: real.late.id } })).toBe(1);
    expect(await db.notification.count({ where: { userId: { in: [real.ready.id, real.off.id] } } })).toBe(0);
  });

  it("mencoba ulang email yang gagal tanpa menggandakan notifikasi", async () => {
    const meeting = await db.meeting.findFirstOrThrow({ where: { classId: realClassId, number: 2 } });
    await db.reminderJob.create({
      data: {
        userId: real.ready.id,
        meetingId: meeting.id,
        origin: "LECTURER",
        dedupeKey: "uji-gagal",
        scheduledFor: morning,
        message: "Uji",
      },
    });
    const sendMail = vi.fn(async () => {
      throw new Error("SMTP mati");
    });
    for (const minutes of [0, 6, 12, 18]) {
      await runReminders(db, {
        now: new Date(morning.getTime() + minutes * 60_000),
        appUrl: "https://permata.test",
        sendMail,
      });
    }
    expect(sendMail).toHaveBeenCalledTimes(3);
    expect(await db.reminderJob.findUniqueOrThrow({ where: { dedupeKey: "uji-gagal" } })).toMatchObject({
      status: "FAILED",
      lastError: "SMTP mati",
    });
    expect(await db.notification.count({ where: { userId: real.ready.id } })).toBe(1);
  });
});

describe("Unggahan multipart", () => {
  const input = (sizeBytes: number) => ({
    workId: realWorkId,
    fileName: "LKPD Pecahan.pdf",
    contentType: "application/pdf",
    sizeBytes,
  });
  const as = (user: CurrentUser) => ({ db, storage, user });
  const put = (url: string, length: number) =>
    fetch(url, { method: "PUT", body: Buffer.alloc(length, 1) }).then((res) => expect(res.status).toBe(200));

  it("mengunggah, menjeda, melanjutkan, lalu menyelesaikan", async () => {
    const size = 21 * MiB;
    const { id, partCount } = await startUpload(as(real.late), input(size));
    expect(partCount).toBe(3);

    const first = await signParts(as(real.late), id, [1]);
    expect(new URL(first.parts[0].url).searchParams.get("X-Amz-SignedHeaders")).toContain("content-length");
    await put(first.parts[0].url, first.parts[0].length);
    await expect(completeUpload(as(real.late), id)).rejects.toMatchObject({ status: 409 });

    const state = await getUploadState(as(real.late), id);
    expect(state.missingParts).toEqual([2, 3]);
    const rest = await signParts(as(real.late), id, state.missingParts);
    await Promise.all(rest.parts.map((part) => put(part.url, part.length)));

    expect(await completeUpload(as(real.late), id)).toMatchObject({ status: "READY" });
    const file = await db.workFile.findUniqueOrThrow({ where: { id } });
    expect(s3.objects.get(`/permata/${file.objectKey}`)).toHaveLength(size);
    expect(await getDownloadUrl(db, () => storage, real.lecturer, id)).toContain("response-content-disposition=attachment");
    await expect(getDownloadUrl(db, () => storage, real.outsider, id)).rejects.toMatchObject({ status: 404 });
  });

  it("membatalkan unggahan dan membersihkan penyimpanan", async () => {
    const { id } = await startUpload(as(real.late), input(MiB));
    await cancelUpload(as(real.late), id);
    expect(s3.uploads.size).toBe(0);
    expect(await db.workFile.findUnique({ where: { id } })).toBeNull();
  });

  it("menolak orang luar, Dosen, akun demo, dan produk terkunci", async () => {
    const demoCoordinator = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.coordinator } });
    await expect(startUpload(as(real.outsider), input(10))).rejects.toMatchObject({ status: 404 });
    await expect(startUpload(as(real.lecturer), input(10))).rejects.toMatchObject({ status: 403 });
    await expect(startUpload(as(demoCoordinator), input(10))).rejects.toMatchObject({ status: 403 });

    await db.teamStageWork.update({ where: { id: realWorkId }, data: { status: "SUBMITTED" } });
    await expect(startUpload(as(real.late), input(10))).rejects.toMatchObject({ status: 409 });
    await db.teamStageWork.update({ where: { id: realWorkId }, data: { status: "EMERGENCY_REVISION" } });
    const { id } = await startUpload(as(real.late), input(10));
    await cancelUpload(as(real.late), id);
  });
});

describe("Kata sandi dan pembatas", () => {
  it("memeriksa hash dan menolak nilai rusak", async () => {
    const hash = await hashPassword("kata-sandi-uji");
    expect(await verifyPassword("kata-sandi-uji", hash)).toBe(true);
    expect(await verifyPassword("kata-sandi-lain", hash)).toBe(false);
    expect(await verifyPassword("apa pun", null)).toBe(false);
    expect(await verifyPassword("apa pun", "scrypt$$")).toBe(false);
  });

  it("membuka kembali setelah jendela waktu lewat", async () => {
    const isAllowed = createRateLimiter("uji", 2, 1000);
    expect(await Promise.all([isAllowed("a", 0), isAllowed("a", 1), isAllowed("a", 2), isAllowed("b", 2)])).toEqual([
      true,
      true,
      false,
      true,
    ]);
    expect(await isAllowed("a", 1000)).toBe(true);
  });
});
