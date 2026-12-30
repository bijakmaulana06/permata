import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Role } from "@/generated/prisma/enums";
import type { CurrentUser } from "@/server/access";
import { getRubric, RUBRIC_SECTIONS, saveRubric, type RubricView } from "@/server/admin/rubric";
import { getStoryAttachmentUrl, listStories, moderateStory } from "@/server/admin/stories";
import { listUsers, setUserRole } from "@/server/admin/users";
import { createDb, type Db } from "@/server/db";
import { DEMO_EMAILS, resetDemo } from "@/server/seed/demo";
import type { Storage } from "@/server/storage";

let db: Db;
let real: CurrentUser;
let demo: CurrentUser;

const makeUser = (name: string, role: Role) =>
  db.user.create({ data: { name, email: `${name.toLowerCase()}@kampus.test`, role } });
const makeStory = (isDemoSandbox: boolean) =>
  db.story.create({
    data: {
      name: "Penulis",
      institution: "SD",
      email: "penulis@kampus.test",
      role: "Guru",
      context: "Fase 1",
      body: "<b>Isi</b>",
      attachmentKey: "cerita/a.pdf",
      attachmentName: "a.pdf",
      isDemoSandbox,
    },
  });
const storage = () => ({ signDownload: async (key: string) => `signed:${key}` }) as unknown as Storage;
const valuesOf = (view: RubricView) =>
  Object.fromEntries(view.groups.flatMap((g) => g.items.flatMap((i) => i.fields.map((f) => [f.key, f.value]))));

beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  await resetDemo(db);
  demo = await db.user.findUniqueOrThrow({ where: { email: DEMO_EMAILS.coordinator } });
});
afterAll(() => db.$disconnect());
beforeEach(async () => {
  await db.story.deleteMany({ where: { isDemoSandbox: false } });
  await db.user.deleteMany({ where: { isDemoSandbox: false } });
  real = await makeUser("Koordinator", "COORDINATOR_ADMIN");
});

describe("moderasi cerita", () => {
  it("memisahkan cerita simulasi dan cerita nyata", async () => {
    const story = await makeStory(false);
    const simulated = await db.story.findFirstOrThrow({ where: { isDemoSandbox: true } });
    expect((await listStories(db, real, "PENDING")).stories.map((row) => row.id)).toEqual([story.id]);
    const demoList = await listStories(db, demo, "PENDING");
    expect(demoList.stories.every((row) => row.isDemoSandbox)).toBe(true);
    expect(JSON.stringify(demoList)).not.toContain(story.id);

    for (const [user, storyId] of [
      [demo, story.id],
      [real, simulated.id],
    ] as const) {
      await expect(moderateStory(db, user, { storyId, decision: "APPROVE" })).rejects.toMatchObject({ status: 404 });
      await expect(getStoryAttachmentUrl(db, storage, user, storyId)).rejects.toMatchObject({ status: 404 });
    }
    expect((await db.story.findUniqueOrThrow({ where: { id: story.id } })).status).toBe("PENDING");
    expect(await getStoryAttachmentUrl(db, storage, real, story.id)).toBe("signed:cerita/a.pdf");
  });

  it("menjalankan setujui, tarik, dan tolak dengan catatan", async () => {
    const { id: storyId } = await makeStory(false);
    expect(await moderateStory(db, real, { storyId, decision: "APPROVE" })).toBe("APPROVED");
    await expect(moderateStory(db, real, { storyId, decision: "APPROVE" })).rejects.toMatchObject({ status: 409 });
    expect(await moderateStory(db, real, { storyId, decision: "UNPUBLISH" })).toBe("PENDING");
    await expect(moderateStory(db, real, { storyId, decision: "REJECT", note: " " })).rejects.toMatchObject({
      status: 422,
    });
    await moderateStory(db, real, { storyId, decision: "REJECT", note: "Memuat nama siswa." });
    expect(await db.story.findUniqueOrThrow({ where: { id: storyId } })).toMatchObject({
      status: "REJECTED",
      moderationNote: "Memuat nama siswa.",
      moderatedById: real.id,
    });
  });

  it("menolak peran selain koordinator", async () => {
    const lecturer = await makeUser("Dosen", "LECTURER");
    await expect(listStories(db, lecturer, "PENDING")).rejects.toMatchObject({ status: 403 });
    await expect(listUsers(db, lecturer, {})).rejects.toMatchObject({ status: 403 });
    await expect(getRubric(db, lecturer, "VALIDATION")).rejects.toMatchObject({ status: 403 });
    await expect(setUserRole(db, lecturer, { userId: lecturer.id, role: "STUDENT" })).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe("peran pengguna", () => {
  it("tidak pernah menghabiskan koordinator nyata", async () => {
    // Koordinator demo tidak dihitung sebagai pengganti.
    await expect(setUserRole(db, real, { userId: real.id, role: "LECTURER" })).rejects.toMatchObject({ status: 409 });
    const second = await makeUser("Kedua", "COORDINATOR_ADMIN");
    const outcomes = await Promise.allSettled([
      setUserRole(db, real, { userId: second.id, role: "LECTURER" }),
      setUserRole(db, second, { userId: real.id, role: "LECTURER" }),
    ]);
    expect(outcomes.filter((item) => item.status === "fulfilled")).toHaveLength(1);
    expect(await db.user.count({ where: { role: "COORDINATOR_ADMIN", isDemoSandbox: false } })).toBe(1);
  });

  it("tidak menyentuh akun simulasi dari sisi mana pun", async () => {
    const student = await makeUser("Mahasiswa", "STUDENT");
    await expect(setUserRole(db, real, { userId: demo.id, role: "STUDENT" })).rejects.toMatchObject({ status: 404 });
    await expect(setUserRole(db, demo, { userId: student.id, role: "LECTURER" })).rejects.toMatchObject({ status: 403 });
    await expect(setUserRole(db, demo, { userId: demo.id, role: "STUDENT" })).rejects.toMatchObject({ status: 403 });
    const seen = await listUsers(db, demo, { query: "mahasiswa@kampus" });
    expect(seen.total).toBe(0);
    const mine = await listUsers(db, real, {});
    expect(mine.users.map((row) => row.id).sort()).toEqual([real.id, student.id].sort());
    await setUserRole(db, real, { userId: student.id, role: "LECTURER" });
    expect((await listUsers(db, real, { query: "MAHA", role: "LECTURER" })).total).toBe(1);
  });
});

describe("rubrik master", () => {
  it("memuat jumlah tetap 5, 5, dan 7", async () => {
    for (const section of RUBRIC_SECTIONS) {
      const { groups } = await getRubric(db, real, section);
      const counts = groups.map((group) => group.items.length);
      expect(counts).toEqual(section === "VALIDATION" ? [7] : section === "STAGES" ? [5, 5, 5, 5] : [5, 4, 4]);
    }
  });

  it("menyimpan setiap bagian, menolak versi lama, isian kosong, dan kunci asing", async () => {
    for (const section of RUBRIC_SECTIONS) {
      const view = await getRubric(db, real, section);
      const original = valuesOf(view);
      const edited = Object.fromEntries(Object.entries(original).map(([key, value]) => [key, `${value} (uji)`]));
      const total = Object.keys(original).length;
      expect(await saveRubric(db, real, { section, version: view.version, values: edited })).toBe(total);
      expect(valuesOf(await getRubric(db, real, section))).toEqual(edited);

      await expect(saveRubric(db, real, { section, version: view.version, values: original })).rejects.toMatchObject({
        status: 409,
      });
      const { version } = await getRubric(db, real, section);
      const [first] = Object.keys(edited);
      await expect(
        saveRubric(db, real, { section, version, values: { ...edited, [first]: " " } }),
      ).rejects.toMatchObject({ status: 422 });
      await expect(
        saveRubric(db, real, { section, version, values: { ...edited, "aspect:x:id": "y" } }),
      ).rejects.toMatchObject({ status: 422 });
      await saveRubric(db, real, { section, version, values: original });
    }
  });

  it("hanya dapat dibaca dalam Mode Demo", async () => {
    const view = await getRubric(db, demo, "VALIDATION");
    await expect(
      saveRubric(db, demo, { section: "VALIDATION", version: view.version, values: valuesOf(view) }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
