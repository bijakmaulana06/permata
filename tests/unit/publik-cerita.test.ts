import { describe, expect, it, vi } from "vitest";
import { fieldErrors, MAX_ATTACHMENT_BYTES, storySchema } from "@/components/publik/cerita";
import { storyFormMode, verifyTurnstile } from "@/server/publik/story-form";

const valid = {
  name: "Contoh Pengirim",
  institution: "Kampus Contoh",
  email: "contoh@kampus.test",
  role: "Dosen",
  context: "Fase 4",
  body: "a".repeat(80),
};

describe("aturan formulir cerita", () => {
  it("memberi satu pesan per kolom", () => {
    const result = storySchema.safeParse({ ...valid, email: "salah", role: "", body: "pendek" });
    expect(Object.keys(fieldErrors(result.error!)).sort()).toEqual(["body", "email", "role"]);
  });

  it("membatasi lampiran tepat 10 MB dan jenisnya", () => {
    const attachment = (sizeBytes: number, contentType = "application/pdf") =>
      storySchema.safeParse({ ...valid, attachment: { fileName: "a.pdf", contentType, sizeBytes } }).success;
    expect(attachment(MAX_ATTACHMENT_BYTES)).toBe(true);
    expect(attachment(MAX_ATTACHMENT_BYTES + 1)).toBe(false);
    expect(attachment(10, "text/html")).toBe(false);
  });
});

describe("Turnstile", () => {
  it("menutup formulir di produksi bila salah satu kunci kosong", () => {
    expect(storyFormMode({ TURNSTILE_SECRET_KEY: "a" }, "production").kind).toBe("UNAVAILABLE");
    expect(storyFormMode({}, "development").kind).toBe("OPEN");
    expect(storyFormMode({ TURNSTILE_SECRET_KEY: "a", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "b" }, "production")).toEqual({
      kind: "TURNSTILE",
      siteKey: "b",
    });
  });

  it("gagal tertutup", async () => {
    const reply = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status })) as unknown as typeof fetch;
    expect(await verifyTurnstile("s", "t", reply({ success: true }))).toBe(true);
    expect(await verifyTurnstile("s", "t", reply({ success: false }))).toBe(false);
    expect(await verifyTurnstile("s", "t", reply({ success: true }, 500))).toBe(false);
    expect(await verifyTurnstile("s", "", reply({ success: true }))).toBe(false);
    expect(await verifyTurnstile("s", "t", (async () => { throw new Error("putus"); }) as typeof fetch)).toBe(false);
  });
});
