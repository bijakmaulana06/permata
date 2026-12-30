import { describe, expect, it } from "vitest";
import { buildWhatsAppMessage, isReminderDue, reminderTime } from "@/lib/reminders";
import { MAX_PRODUCT_BYTES, MiB, missingParts, partCount, partLength, safeObjectName } from "@/lib/upload-plan";

describe("Waktu pengingat WIB", () => {
  const tuesday9 = new Date("2027-01-12T09:00:00+07:00");

  it.each([
    ["EVENING_BEFORE", "2027-01-11T19:30:00+07:00"],
    ["MORNING_OF", "2027-01-12T06:30:00+07:00"],
    ["DAY_BEFORE", "2027-01-11T09:00:00+07:00"],
  ] as const)("%s", (choice, expected) => {
    expect(reminderTime(tuesday9, choice)).toEqual(new Date(expected));
  });

  it("kelas sebelum pukul 07.00 WIB tidak bergeser sehari", () => {
    const early = new Date("2027-01-12T06:45:00+07:00"); // masih 11 Januari di UTC
    expect(reminderTime(early, "MORNING_OF")).toEqual(new Date("2027-01-12T06:30:00+07:00"));
  });

  it("tidak mengirim sebelum waktunya, setelah kelas mulai, atau saat dimatikan", () => {
    expect(isReminderDue(tuesday9, "MORNING_OF", new Date("2027-01-12T06:29:00+07:00"))).toBe(false);
    expect(isReminderDue(tuesday9, "MORNING_OF", new Date("2027-01-12T06:30:00+07:00"))).toBe(true);
    expect(isReminderDue(tuesday9, "MORNING_OF", tuesday9)).toBe(false);
    expect(isReminderDue(tuesday9, "OFF", new Date("2027-01-12T08:00:00+07:00"))).toBe(false);
  });

  it("menyusun pesan WhatsApp siap tempel", () => {
    const text = buildWhatsAppMessage({
      className: "PGSD 2026 A",
      meetingNumber: 9,
      meetingTitle: "Produksi draf 1",
      startsAt: tuesday9,
      message: " Tinggal sedikit lagi. ",
      students: [{ name: "Putri", missing: ["QUIZ", "FORUM"] }],
      url: "https://contoh.test/mahasiswa",
    });
    expect(text).toBe(
      [
        "*PGSD 2026 A*",
        "Pertemuan 9: Produksi draf 1",
        "Selasa, 12 Januari 2027 pukul 09.00",
        "",
        "Tinggal sedikit lagi.",
        "",
        "*Belum siap (1):*",
        "1. Putri (kuis, pertanyaan forum)",
        "",
        "Lanjutkan belajar: https://contoh.test/mahasiswa",
      ].join("\n"),
    );
  });
});

describe("Rencana unggahan 200 MB", () => {
  it("membagi 200 MiB menjadi 20 bagian yang jumlahnya tepat", () => {
    expect(partCount(MAX_PRODUCT_BYTES)).toBe(20);
    const size = 25 * MiB + 7;
    const parts = [1, 2, 3].map((n) => partLength(n, size));
    expect(parts).toEqual([10 * MiB, 10 * MiB, 5 * MiB + 7]);
    expect(() => partLength(4, size)).toThrow();
    expect(() => partLength(0, size)).toThrow();
  });

  it("menemukan bagian yang hilang atau terpotong untuk dilanjutkan", () => {
    const size = 25 * MiB;
    expect(
      missingParts(
        [
          { partNumber: 1, size: 10 * MiB },
          { partNumber: 2, size: 3 },
        ],
        size,
      ),
    ).toEqual([2, 3]);
  });

  it("membersihkan nama berkas", () => {
    expect(safeObjectName("../../LKPD Pecahan (final).pdf")).toBe("LKPD-Pecahan-final-.pdf");
    expect(safeObjectName("…")).toBe("berkas");
  });
});
