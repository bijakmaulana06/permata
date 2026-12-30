import { afterAll, beforeAll, describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { MAX_ATTACHMENT_BYTES } from "@/components/publik/cerita";
import { TOOLKIT } from "@/components/publik/perangkat";
import { createDb, type Db } from "@/server/db";
import { completeStoryAttachment, listPublicStories, submitStory, type StoryGuards } from "@/server/publik/stories";
import { buildToolkitFile } from "@/server/publik/toolkit";
import { createRateLimiter } from "@/server/rate-limit";
import { seedMaster } from "@/server/seed/master";
import { createStorage, type Storage } from "@/server/storage";
import { startFakeS3 } from "./fake-s3";

let db: Db;
let s3: Awaited<ReturnType<typeof startFakeS3>>;
let storage: Storage;
const secret = "rahasia-uji";

const story = {
  name: "Contoh Pengirim",
  institution: "Kampus Contoh",
  email: "contoh@kampus.test",
  role: "Dosen",
  context: "Fase 4, kelas uji",
  body: "Naskah uji yang cukup panjang untuk memenuhi batas sedikitnya delapan puluh karakter pada formulir cerita.",
};
const guards = (change: Partial<StoryGuards> = {}): StoryGuards => ({
  verifyHuman: async () => true,
  isAllowed: async () => true,
  storage,
  secret,
  ...change,
});
const pdf = (sizeBytes: number) => ({ fileName: "bukti kelas.pdf", contentType: "application/pdf", sizeBytes });

beforeAll(async () => {
  db = createDb(process.env.TEST_DATABASE_URL);
  s3 = await startFakeS3();
  storage = createStorage({ R2_ENDPOINT: s3.endpoint, R2_ACCESS_KEY_ID: "uji", R2_SECRET_ACCESS_KEY: "uji", R2_BUCKET: "permata" });
  await seedMaster(db);
});
afterAll(async () => {
  await s3.close();
  await db.$disconnect();
});

describe("cerita penerapan", () => {
  it("menyimpan kiriman sebagai PENDING dan mengabaikan status dari pengirim", async () => {
    const { id, upload } = await submitStory(db, { ...story, status: "APPROVED", isDemoSandbox: true }, guards());
    expect(upload).toBeNull();
    expect(await db.story.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "PENDING", isDemoSandbox: false });
    expect(await listPublicStories(db)).toEqual([]);
  });

  it("menampilkan hanya cerita nyata yang disetujui, tanpa email", async () => {
    await db.story.createMany({
      data: [
        { ...story, name: "Disetujui", status: "APPROVED" },
        { ...story, name: "Sandbox", status: "APPROVED", isDemoSandbox: true },
        { ...story, name: "Ditolak", status: "REJECTED" },
      ],
    });
    const stories = await listPublicStories(db);
    expect(stories.map((item) => item.name)).toEqual(["Disetujui"]);
    expect(stories[0]).not.toHaveProperty("email");
  });

  it("menolak tanpa menyimpan bila isian, verifikasi, atau batas kiriman gagal", async () => {
    const before = await db.story.count();
    const limiter = createRateLimiter("uji", 1, 60_000);
    await limiter("ip");
    await expect(submitStory(db, { ...story, email: "salah" }, guards())).rejects.toThrow();
    await expect(submitStory(db, story, guards({ verifyHuman: async () => false }))).rejects.toMatchObject({ status: 403 });
    await expect(submitStory(db, story, guards({ isAllowed: () => limiter("ip") }))).rejects.toMatchObject({ status: 409 });
    await expect(submitStory(db, { ...story, attachment: pdf(10) }, guards({ storage: null }))).rejects.toMatchObject({ status: 409 });
    await expect(submitStory(db, { ...story, attachment: pdf(MAX_ATTACHMENT_BYTES + 1) }, guards())).rejects.toThrow();
    expect(await db.story.count()).toBe(before);
  });

  it("mencatat lampiran setelah berkasnya benar-benar ada", async () => {
    const body = Buffer.from("isi pdf uji");
    const { id, upload } = await submitStory(db, { ...story, attachment: pdf(body.length) }, guards());
    const { url, ticket } = upload!;
    await expect(completeStoryAttachment(db, { ticket }, { storage, secret })).rejects.toMatchObject({ status: 409 });
    expect((await db.story.findUniqueOrThrow({ where: { id } })).attachmentKey).toBeNull();

    await fetch(url, { method: "PUT", body });
    await completeStoryAttachment(db, { ticket }, { storage, secret });
    await completeStoryAttachment(db, { ticket }, { storage, secret });
    expect(await db.story.findUniqueOrThrow({ where: { id } })).toMatchObject({ attachmentName: "bukti kelas.pdf", attachmentSize: body.length });
  });

  it("menolak tiket palsu, tiket kedaluwarsa, dan ukuran yang berbeda", async () => {
    const { id, upload } = await submitStory(db, { ...story, attachment: pdf(5) }, guards());
    const { url, ticket } = upload!;
    await fetch(url, { method: "PUT", body: "lebih dari lima" });
    await expect(completeStoryAttachment(db, { ticket: `x${ticket}` }, { storage, secret })).rejects.toMatchObject({ status: 403 });
    await expect(completeStoryAttachment(db, { ticket }, { storage, secret }, Date.now() + 2 * 3_600_000)).rejects.toMatchObject({ status: 403 });
    await expect(completeStoryAttachment(db, { ticket }, { storage, secret })).rejects.toMatchObject({ status: 422 });
    expect((await db.story.findUniqueOrThrow({ where: { id } })).attachmentKey).toBeNull();
  });

  it("tidak meninggalkan cerita ganda bila penyimpanan gagal", async () => {
    const before = await db.story.count();
    const broken = { ...storage, start: async () => Promise.reject(new Error("R2 mati")) };
    await expect(submitStory(db, { ...story, attachment: pdf(5) }, guards({ storage: broken }))).rejects.toThrow("R2 mati");
    expect(await db.story.count()).toBe(before);
  });
});

describe("perangkat dosen", () => {
  it("membuat setiap berkas dan paket lengkap", async () => {
    for (const item of TOOLKIT) {
      const file = await buildToolkitFile(db, item.slug);
      expect(file!.data.subarray(0, 2).toString()).toBe("PK");
      expect(file!.fileName).toMatch(/^draf-/);
    }
    expect((await buildToolkitFile(db, "paket-lengkap"))!.fileName).toBe("perangkat-permata.zip");
    expect(await buildToolkitFile(db, "../.env")).toBeNull();
  });

  it("mengambil rubrik dari database", async () => {
    await db.skillIndicator.updateMany({ where: { skillKey: "CREATIVITY", order: 1 }, data: { name: "Indikator suntingan" } });
    const book = new ExcelJS.Workbook();
    await book.xlsx.load((await buildToolkitFile(db, "rubrik-4c"))!.data as unknown as ArrayBuffer);
    const names = book.getWorksheet("Penilaian")!.getColumn(2).values;
    expect(names).toContain("Indikator suntingan");
  });
});
