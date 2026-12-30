import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/enums";
import { AccessError, type CurrentUser } from "@/server/access";
import { listUsers, setUserRole } from "@/server/admin/users";
import { getStaffClass } from "@/server/class-access";
import { createDb, type Db } from "@/server/db";
import { checkService } from "@/server/developer/checks";
import { addStaff, listStaff, renewStaffPassword } from "@/server/developer/accounts";
import { clearService, listChanges, listSettings, saveService } from "@/server/developer/services";
import { createClass, listClasses } from "@/server/lecturer/classes";
import { MailError } from "@/server/mail";
import { hashPassword, verifyPassword } from "@/server/password";
import { runReminders } from "@/server/reminder-runner";
import { resetDemo } from "@/server/seed/demo";
import { loadSettings } from "@/server/settings";

const PASSWORD = "sandi-uji-developer";
let db: Db;
let hash: string;
let developer: CurrentUser;
let coordinator: CurrentUser;

const makeUser = (name: string, role: Role) =>
  db.user.create({ data: { name, email: `${name.toLowerCase()}@kampus.test`, role, passwordHash: hash } });

beforeAll(async () => {
  for (const key of ["EMAIL_FROM", "RESEND_API_KEY", "SMTP_HOST", "SMTP_URL", "TURNSTILE_SECRET_KEY"]) vi.stubEnv(key, "");
  vi.stubEnv("AUTH_SECRET", "rahasia-uji");
  db = createDb(process.env.TEST_DATABASE_URL);
  hash = await hashPassword(PASSWORD);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await db.$disconnect();
});
beforeEach(async () => {
  await db.serviceSetting.deleteMany();
  await db.serviceSettingLog.deleteMany();
  await db.classroom.deleteMany();
  await db.user.deleteMany();
  developer = await makeUser("Dev", "DEVELOPER");
  coordinator = await makeUser("Koordinator", "COORDINATOR_ADMIN");
});

const input = { EMAIL_FROM: "Permata <halo@mail.test>", RESEND_API_KEY: "re_sangat_rahasia" };

it("menyimpan terenkripsi dan tidak pernah mengembalikan rahasia", async () => {
  expect(await saveService(db, developer, "resend", input, PASSWORD)).toBe(2);
  expect(await loadSettings(db)).toMatchObject(input);

  const raw = JSON.stringify([await db.serviceSetting.findMany(), await db.serviceSettingLog.findMany()]);
  expect(raw).not.toContain("re_sangat_rahasia");
  const views = await listSettings(db, developer);
  expect(JSON.stringify(views)).not.toContain("re_sangat_rahasia");
  expect(views.RESEND_API_KEY).toMatchObject({ source: "BROWSER", value: "" });
  expect((await listChanges(db, developer))[0]).toMatchObject({ actor: "dev@kampus.test", action: "Disimpan" });
});

it("mempertahankan rahasia yang dikosongkan dan menghapus bila diminta", async () => {
  await saveService(db, developer, "resend", input, PASSWORD);
  expect(await saveService(db, developer, "resend", { ...input, RESEND_API_KEY: "" }, PASSWORD)).toBe(0);
  expect((await loadSettings(db)).RESEND_API_KEY).toBe(input.RESEND_API_KEY);
  expect(await clearService(db, developer, "resend", PASSWORD)).toBe(2);
  expect((await loadSettings(db)).RESEND_API_KEY).toBeUndefined();
});

it("menandai isian yang tidak terbaca setelah AUTH_SECRET diganti", async () => {
  await saveService(db, developer, "resend", input, PASSWORD);
  vi.stubEnv("AUTH_SECRET", "rahasia-baru");
  try {
    expect((await listSettings(db, developer)).RESEND_API_KEY.source).toBe("UNREADABLE");
    expect((await loadSettings(db)).RESEND_API_KEY).toBeUndefined();
  } finally {
    vi.stubEnv("AUTH_SECRET", "rahasia-uji");
  }
});

it("menolak peran lain, sandi salah, dan isian tidak sah tanpa mengubah apa pun", async () => {
  await expect(listSettings(db, coordinator)).rejects.toMatchObject({ status: 403 });
  await expect(saveService(db, coordinator, "resend", input, PASSWORD)).rejects.toMatchObject({ status: 403 });
  await expect(saveService(db, developer, "resend", input, "salah")).rejects.toMatchObject({ status: 403 });
  await expect(clearService(db, developer, "resend", "salah")).rejects.toMatchObject({ status: 403 });
  await expect(
    saveService(db, developer, "resend", { ...input, RESEND_API_KEY: "bukan kunci" }, PASSWORD),
  ).rejects.toMatchObject({ status: 422 });
  expect(await db.serviceSetting.count()).toBe(0);
});

it("tidak membuka akun Developer untuk Dosen Koordinator", async () => {
  const student = await makeUser("Rani", "STUDENT");
  const { users } = await listUsers(db, coordinator, {});
  expect(users.map((user) => user.id)).not.toContain(developer.id);
  expect((await listUsers(db, coordinator, { role: "DEVELOPER" })).users).toHaveLength(2);
  await expect(setUserRole(db, coordinator, { userId: developer.id, role: "STUDENT" })).rejects.toMatchObject({ status: 404 });
  await expect(setUserRole(db, coordinator, { userId: student.id, role: "DEVELOPER" as never })).rejects.toThrow();
  await expect(listUsers(db, developer, {})).rejects.toBeInstanceOf(AccessError);
});

it("tidak membuka data kelas untuk Developer", async () => {
  await resetDemo(db);
  const classroom = await createClass(db, coordinator, {
    name: "Kelas nyata",
    courseName: "Bahan Ajar",
    semester: "Genap",
    firstMeeting: new Date("2027-02-01T02:00:00Z"),
  });
  const classId = typeof classroom === "string" ? classroom : classroom.id;
  await expect(getStaffClass(db, coordinator, classId)).resolves.toBeTruthy();
  await expect(getStaffClass(db, developer, classId)).rejects.toMatchObject({ status: 404 });
  await expect(listClasses(db, developer)).rejects.toMatchObject({ status: 403 });
});

it("mengenali kunci Turnstile yang salah", async () => {
  await saveService(db, developer, "turnstile", { TURNSTILE_SECRET_KEY: "kunci" }, PASSWORD);
  const env = await loadSettings(db);
  const answer = (code: string) => async () => Response.json({ success: false, "error-codes": [code] });
  await expect(checkService(developer, env, "turnstile", answer("invalid-input-secret"))).rejects.toMatchObject({ status: 422 });
  expect(await checkService(developer, env, "turnstile", answer("invalid-input-response"))).toContain("dikenali");
});

it("menunda pengingat saat kuota habis tanpa menggandakan notifikasi", async () => {
  const student = await makeUser("Rani", "STUDENT");
  const now = new Date("2026-12-27T03:00:00Z");
  const retryAt = new Date("2026-12-28T00:05:00Z");
  // Pertemuan contoh cukup di sini. Penerimanya akun nyata, jadi emailnya tetap dikirim.
  await resetDemo(db);
  const meeting = await db.meeting.findFirstOrThrow({ where: { number: 16 } });
  await db.meeting.update({ where: { id: meeting.id }, data: { startsAt: new Date("2026-12-29T02:00:00Z") } });
  await db.reminderJob.deleteMany();
  const job = await db.reminderJob.create({
    data: { userId: student.id, meetingId: meeting.id, origin: "SCHEDULED", dedupeKey: "uji", scheduledFor: now, message: "Ayo" },
  });
  const run = (at: Date, sendMail: (mail: { idempotencyKey?: string }) => Promise<void>) =>
    runReminders(db, { now: at, appUrl: "http://localhost:3000", sendMail });

  await run(now, async () => {
    throw new MailError("habis", "daily_quota_exceeded", retryAt);
  });
  expect(await db.reminderJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ status: "PENDING", tries: 1, scheduledFor: retryAt });

  const keys: (string | undefined)[] = [];
  expect(await run(retryAt, async (mail) => void keys.push(mail.idempotencyKey))).toMatchObject({ sent: 1 });
  expect(keys).toEqual([`pengingat/${job.id}`]);
  expect(await db.notification.count({ where: { userId: student.id } })).toBe(1);
});

const lecturer = { name: "Dosen Baru", email: " Baru@Kampus.test ", role: "LECTURER" as const };

it("membuat akun dosen dengan kata sandi sementara yang tidak tercatat di riwayat", async () => {
  const { email, password } = await addStaff(db, developer, lecturer, PASSWORD);
  expect(email).toBe("baru@kampus.test");
  const saved = await db.user.findUniqueOrThrow({ where: { email } });
  expect(saved.role).toBe("LECTURER");
  expect(await verifyPassword(password!, saved.passwordHash)).toBe(true);
  expect(JSON.stringify(await db.serviceSettingLog.findMany())).not.toContain(password);
  expect((await listStaff(db, developer)).map((row) => row.email)).toContain(email);

  const renewed = await renewStaffPassword(db, developer, saved.id, PASSWORD);
  const after = await db.user.findUniqueOrThrow({ where: { email } });
  expect(await verifyPassword(password!, after.passwordHash)).toBe(false);
  expect(await verifyPassword(renewed.password!, after.passwordHash)).toBe(true);
});

it("menaikkan peran akun yang ada tanpa mengubah kata sandinya, dan tidak pernah menurunkan", async () => {
  const student = await makeUser("Mahasiswa", "STUDENT");
  const result = await addStaff(db, developer, { ...lecturer, email: student.email }, PASSWORD);
  expect(result.password).toBeUndefined();
  expect(await db.user.findUniqueOrThrow({ where: { id: student.id } })).toMatchObject({ role: "LECTURER", name: "Mahasiswa", passwordHash: hash });
  await expect(addStaff(db, developer, { ...lecturer, email: coordinator.email }, PASSWORD)).rejects.toThrow("milik Dosen Koordinator");
  await expect(addStaff(db, developer, { ...lecturer, email: developer.email }, PASSWORD)).rejects.toThrow("tidak dapat dipakai");
});

it("menolak peran lain, sandi salah, dan akun Developer sebagai sasaran", async () => {
  await expect(addStaff(db, coordinator, lecturer, PASSWORD)).rejects.toBeInstanceOf(AccessError);
  await expect(addStaff(db, developer, lecturer, "salah")).rejects.toThrow("tidak cocok");
  await expect(addStaff(db, developer, { ...lecturer, role: "DEVELOPER" as never }, PASSWORD)).rejects.toThrow("Pilih peran");
  await expect(renewStaffPassword(db, developer, developer.id, PASSWORD)).rejects.toThrow("tidak ditemukan");
  expect(await db.user.count()).toBe(2);
});
