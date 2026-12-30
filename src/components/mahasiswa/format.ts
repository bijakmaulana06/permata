const WIB = "Asia/Jakarta";

/** "Sel, 29 Des pukul 09.00" */
export function shortWhen(date: Date): string {
  const day = new Intl.DateTimeFormat("id-ID", { timeZone: WIB, weekday: "short", day: "numeric", month: "short" }).format(date);
  return `${day} pukul ${clockWib(date)}`;
}

export function clockWib(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: WIB, hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(date)
    .replace(":", ".");
}

export function shortDate(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", { timeZone: WIB, day: "numeric", month: "short" }).format(date);
}

/** Skor dua desimal: 2.5 → "2,50". */
export const score2 = (value: number | null) => (value === null ? "–" : value.toFixed(2).replace(".", ","));
export const score1 = (value: number) => value.toFixed(1).replace(".", ",");

/** Waktu pemutar: 95 → "1.35". */
export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}.${String(total % 60).padStart(2, "0")}`;
}

export function fileSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(mb >= 100 ? 0 : 1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
