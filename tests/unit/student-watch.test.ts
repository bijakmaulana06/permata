import { beforeAll, describe, expect, it } from "vitest";
import { nextUnitStep } from "@/server/student/unit-step";
import { MAX_GAP_SEC, plausiblePosition, readWatch, signWatch, WATCH_RATE } from "@/server/student/watch-token";
import { httpUrl } from "@/server/student/http-url";

beforeAll(() => {
  process.env.AUTH_SECRET = "rahasia-uji";
});

const claim = { userId: "u1", segmentId: "s1", positionSec: 30, issuedAt: 1_000_000 };

describe("token tontonan", () => {
  it("hanya berlaku untuk pemilik dan segmennya, dan menolak isi yang diubah", () => {
    const token = signWatch(claim);
    expect(readWatch(token, "u1", "s1")).toEqual(claim);
    expect(readWatch(token, "u2", "s1")).toBeNull();
    expect(readWatch(token, "u1", "s2")).toBeNull();
    const forged = Buffer.from(JSON.stringify({ ...claim, positionSec: 999 })).toString("base64url");
    expect(readWatch(`${forged}.${token.split(".")[1]}`, "u1", "s1")).toBeNull();
    expect(readWatch("rusak", "u1", "s1")).toBeNull();
  });

  it("maju paling jauh sebesar waktu nyata, tanpa bonus per laporan", () => {
    expect(plausiblePosition(claim, 1_000_000)).toBe(30);
    expect(plausiblePosition(claim, 1_010_000)).toBeCloseTo(30 + 10 * WATCH_RATE);
    expect(plausiblePosition(claim, 900_000)).toBe(30);
    expect(plausiblePosition(claim, 1_000_000 + 3_600_000)).toBeCloseTo(30 + MAX_GAP_SEC * WATCH_RATE);
  });
});

describe("langkah berikutnya di unit", () => {
  const base = { closing: "OPEN", readingsDone: false, forumQuestionSent: false } as const;
  it("mengikuti urutan putar, jawab, penutup, baca, forum", () => {
    const one = { order: 1, watched: true, question: "NEEDS_GUIDANCE" } as const;
    expect(nextUnitStep({ ...base, segments: [one, { order: 2, watched: false, question: "OPEN" }] })).toEqual({ kind: "WATCH", order: 2 });
    expect(nextUnitStep({ ...base, segments: [one, { order: 2, watched: true, question: "OPEN" }] })).toEqual({ kind: "ANSWER", order: 2 });
    expect(nextUnitStep({ ...base, segments: [one] }).kind).toBe("CLOSING");
    expect(nextUnitStep({ ...base, segments: [one], closing: "PASSED" }).kind).toBe("READ");
    expect(nextUnitStep({ ...base, segments: [one], closing: "PASSED", readingsDone: true }).kind).toBe("FORUM");
  });
});

describe("tautan luar", () => {
  it("hanya menerima http dan https", () => {
    for (const ok of ["", "https://drive.google.com/x", "http://contoh.id"]) expect(httpUrl.safeParse(ok).success).toBe(true);
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "ftp://a.b", "contoh.id", "https://a@b.c"]) {
      expect(httpUrl.safeParse(bad).success).toBe(false);
    }
  });
});
