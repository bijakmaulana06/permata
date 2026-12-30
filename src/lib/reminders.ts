import type { ReadinessRequirement } from "./pedagogy-rules";

export type ReminderChoice = "EVENING_BEFORE" | "MORNING_OF" | "DAY_BEFORE" | "OFF";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Waktu Indonesia Barat, UTC+7 tanpa perubahan musim. */
export const WIB_OFFSET_MS = 7 * HOUR;

export const REMINDER_LABEL: Record<ReminderChoice, string> = {
  EVENING_BEFORE: "Malam sebelum kelas, 19.30",
  MORNING_OF: "Pagi hari kelas, 06.30",
  DAY_BEFORE: "Satu hari sebelum kelas, 09.00",
  OFF: "Tidak perlu",
};

/** Waktu kirim pengingat untuk satu pertemuan, dihitung menurut tanggal WIB. */
export function reminderTime(classStartsAt: Date, choice: ReminderChoice): Date | null {
  if (choice === "OFF") return null;
  const midnightWib = Math.floor((classStartsAt.getTime() + WIB_OFFSET_MS) / DAY) * DAY - WIB_OFFSET_MS;
  const offset = {
    EVENING_BEFORE: -DAY + 19.5 * HOUR,
    MORNING_OF: 6.5 * HOUR,
    DAY_BEFORE: -DAY + 9 * HOUR,
  }[choice];
  return new Date(midnightWib + offset);
}

/** Jatuh tempo, tetapi tidak dikirim lagi setelah kelas dimulai. */
export function isReminderDue(classStartsAt: Date, choice: ReminderChoice, now: Date): boolean {
  const at = reminderTime(classStartsAt, choice);
  return at !== null && now >= at && now < classStartsAt;
}

const REQUIREMENT_LABEL: Record<ReadinessRequirement, string> = {
  VIDEO: "video",
  QUIZ: "kuis",
  READING: "bacaan",
  FORUM: "pertanyaan forum",
};

export function describeMissing(missing: readonly ReadinessRequirement[]): string {
  return missing.map((item) => REQUIREMENT_LABEL[item]).join(", ");
}

/** Tanggal dan jam WIB, misalnya "Selasa, 12 Januari 2027 pukul 09.00". */
export function formatWib(date: Date): string {
  const day = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", dateStyle: "full" }).format(date);
  const time = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  return `${day} pukul ${time.replace(":", ".")}`;
}

/** Teks siap tempel untuk tombol "Salin Daftar Belum Siap & Pesan WhatsApp". */
export function buildWhatsAppMessage(input: {
  className: string;
  meetingNumber: number;
  meetingTitle: string;
  startsAt: Date | null;
  message: string;
  students: readonly { name: string; missing: readonly ReadinessRequirement[] }[];
  url: string;
}): string {
  const lines = [`*${input.className}*`, `Pertemuan ${input.meetingNumber}: ${input.meetingTitle}`];
  if (input.startsAt) lines.push(formatWib(input.startsAt));
  lines.push("", input.message.trim(), "");
  if (input.students.length === 0) {
    lines.push("Semua mahasiswa sudah siap. Terima kasih.");
  } else {
    lines.push(`*Belum siap (${input.students.length}):*`);
    input.students.forEach((student, i) => {
      lines.push(`${i + 1}. ${student.name} (${describeMissing(student.missing)})`);
    });
  }
  lines.push("", `Lanjutkan belajar: ${input.url}`);
  return lines.join("\n");
}
