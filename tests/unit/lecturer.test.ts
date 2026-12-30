import { describe, expect, it } from "vitest";
import { makeJoinCode, parseEmailList } from "@/server/lecturer/classes";
import { guardFormula, toCsv } from "@/server/lecturer/export";
import { fromWibInput, parseClock, toWibInput } from "@/server/lecturer/format";
import {
  carryWatch,
  emptyQuestion,
  extractYouTubeId,
  mergeDraft,
  normalizeVideoUrl,
  splitDraft,
  spreadEvenly,
  type SegmentDraft,
} from "@/server/lecturer/material-draft";
import { pickCurrentMeeting } from "@/server/lecturer/readiness-board";

const question = (prompt: string) => ({
  id: `q-${prompt}`,
  prompt,
  options: [true, false].map((isCorrect, i) => ({ id: null, label: `Pilihan ${i}`, isCorrect, feedback: "Umpan balik" })),
});
const segment = (id: string, startSec: number, endSec: number): SegmentDraft => ({
  id,
  title: `Segmen ${id}`,
  startSec,
  endSec,
  transcript: ["satu", "dua", "tiga", "empat"],
  question: question(id),
});

describe("pemotong segmen", () => {
  it("membagi dengan soal tetap di potongan pertama dan transkrip mengikuti waktu", () => {
    const [first, second, third] = splitDraft([segment("a", 0, 200), segment("b", 200, 400)], 0, 100);
    expect(first).toMatchObject({ id: "a", endSec: 100, transcript: ["satu", "dua"], question: { id: "q-a" } });
    expect(second).toMatchObject({ id: null, startSec: 100, endSec: 200, transcript: ["tiga", "empat"], question: { id: null } });
    expect(third.id).toBe("b");
  });

  it("menggabungkan dengan soal pertama, atau soal kedua bila yang pertama kosong", () => {
    const [a, b] = [segment("a", 0, 100), segment("b", 100, 200)];
    expect(mergeDraft([a, b], 0)).toEqual([expect.objectContaining({ id: "a", endSec: 200, question: a.question })]);
    expect(mergeDraft([{ ...a, question: emptyQuestion() }, b], 0)[0].question).toEqual(b.question);
  });

  it("membagi rata tanpa celah", () => {
    const parts = spreadEvenly([segment("a", 0, 1), segment("b", 1, 2), segment("c", 2, 3)], 500);
    expect(parts.map((part) => [part.startSec, part.endSec])).toEqual([[0, 167], [167, 333], [333, 500]]);
  });
});

describe("pemindahan tontonan", () => {
  const now = new Date("2027-01-02T00:00:00Z");
  const done = new Date("2027-01-01T00:00:00Z");
  const full = [
    { startSec: 0, endSec: 100, completedAt: done },
    { startSec: 100, endSec: 200, completedAt: done },
  ];
  it("menandai tuntas bila seluruh rentang sudah ditonton", () => {
    expect(carryWatch(full, { startSec: 0, endSec: 50 }, now)).toEqual({ maxWatchedSec: 50, completedAt: done });
    expect(carryWatch(full, { startSec: 50, endSec: 200 }, now)).toEqual({ maxWatchedSec: 150, completedAt: done });
  });
  it("menyimpan bagian yang sudah ditonton tanpa menganggapnya tuntas", () => {
    expect(carryWatch(full, { startSec: 100, endSec: 260 }, now)).toEqual({ maxWatchedSec: 100, completedAt: null });
    expect(carryWatch([{ startSec: 0, endSec: 60, completedAt: null }], { startSec: 0, endSec: 60 }, now)).toEqual({
      maxWatchedSec: 60,
      completedAt: now,
    });
  });
  it("tidak melompati celah", () => {
    expect(carryWatch([full[1]], { startSec: 0, endSec: 200 }, now)).toEqual({ maxWatchedSec: 0, completedAt: null });
  });
});

describe("alamat video", () => {
  it.each([
    "https://youtu.be/dQw4w9WgXcQ?t=10",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=x",
    "https://m.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ])("mengenali %s", (url) => expect(extractYouTubeId(url)).toBe("dQw4w9WgXcQ"));
  it.each(["http://youtu.be/dQw4w9WgXcQ", "https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ", "javascript:alert(1)", "https://youtu.be/pendek"])(
    "menolak %s",
    (url) => expect(extractYouTubeId(url)).toBeNull(),
  );
  it("menuntut https dan akhiran m3u8 untuk HLS", () => {
    expect(normalizeVideoUrl("MP4", "http://a.test/v.mp4")).toBeNull();
    expect(normalizeVideoUrl("MP4", "https://a.test/v.mp4")).toBe("https://a.test/v.mp4");
    expect(normalizeVideoUrl("HLS", "https://a.test/v.mp4")).toBeNull();
    expect(normalizeVideoUrl("HLS", "https://a.test/v.m3u8?k=1")).toBe("https://a.test/v.m3u8?k=1");
  });
});

describe("ekspor", () => {
  it.each(["=1+1", "+62812", "-2", "@SUM(A1)", "\tx", " =HYPERLINK(1)"])("menahan rumus %j", (text) =>
    expect(guardFormula(text)).toBe(`'${text}`),
  );
  it("menulis BOM, angka tanpa petik, dan petik ganda yang lolos", () => {
    const csv = toCsv({ name: "x", header: ["Nama", "Skor"], rows: [['Ani "A", S', 2.68], ["=cmd|' /C calc'!A0", null]] });
    expect(csv).toBe('\uFEFF"Nama","Skor"\r\n"Ani ""A"", S",2.68\r\n"\'=cmd|\' /C calc\'!A0",\r\n');
  });
});

describe("masukan dosen", () => {
  it("memisahkan daftar email tempelan", () => {
    expect(parseEmailList("Ani <ANI@kampus.id>; budi@kampus.id,\nani@kampus.id salah@")).toEqual({
      emails: ["ani@kampus.id", "budi@kampus.id"],
      invalid: ["salah@"],
    });
  });
  it("membuat kode kelas acak tanpa huruf yang mirip", () => {
    const codes = new Set(Array.from({ length: 200 }, makeJoinCode));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^[A-HJKMNP-Z2-9]{8}$/);
  });
  it("membaca waktu WIB dan durasi", () => {
    expect(fromWibInput("2027-01-12T09:00")?.toISOString()).toBe("2027-01-12T02:00:00.000Z");
    expect(toWibInput(new Date("2027-01-12T02:00:00Z"))).toBe("2027-01-12T09:00");
    expect([parseClock("8:30"), parseClock("8.05"), parseClock("90"), parseClock("1:75")]).toEqual([510, 485, 90, null]);
  });
  it("memilih pertemuan yang sedang berlangsung, lalu yang terakhir", () => {
    const at = (iso: string) => ({ startsAt: new Date(iso), durationMin: 150 });
    const meetings = [at("2027-01-05T02:00:00Z"), at("2027-01-12T02:00:00Z")];
    expect(pickCurrentMeeting(meetings, new Date("2027-01-05T03:00:00Z"))).toBe(meetings[0]);
    expect(pickCurrentMeeting(meetings, new Date("2027-01-05T05:00:00Z"))).toBe(meetings[1]);
    expect(pickCurrentMeeting(meetings, new Date("2027-03-01T00:00:00Z"))).toBe(meetings[1]);
  });
});
