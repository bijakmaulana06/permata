/** Format Indonesia dan waktu WIB. Murni, dipakai server dan browser. */
import { WIB_OFFSET_MS } from "@/lib/reminders";

const DAY = 86_400_000;

/** `2,5` atau `75`. Angka utuh ditulis tanpa koma kecuali `digits` diisi. */
export function formatNumber(value: number, digits?: number): string {
  return new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: digits ?? 0,
    maximumFractionDigits: digits ?? 2,
  }).format(value);
}

/** Nilai untuk `<input type="datetime-local">` menurut jam WIB. */
export function toWibInput(date: Date | null): string {
  return date ? new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 16) : "";
}

/** Kebalikan `toWibInput`. Mengembalikan null bila kosong atau tidak sah. */
export function fromWibInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function addDaysToWibInput(value: string, days: number): string {
  const date = fromWibInput(value);
  return date ? toWibInput(new Date(date.getTime() + days * DAY)) : value;
}

/** "Sel, 12 Jan 2027, 09.00" untuk tabel padat. */
export function formatWibShort(date: Date): string {
  const day = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
  return `${day}, ${wibClock(date)}`;
}

export function wibClock(date: Date): string {
  return toWibInput(date).slice(11).replace(":", ".");
}

/** Detik menjadi `m:dd`. */
export function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** `8:30`, `8.30`, atau `510` menjadi detik; null bila tidak terbaca. */
export function parseClock(value: string): number | null {
  const text = value.trim();
  const parts = /^(\d{1,3})[:.](\d{1,2})$/.exec(text);
  if (parts) return Number(parts[2]) < 60 ? Number(parts[1]) * 60 + Number(parts[2]) : null;
  return /^\d{1,5}$/.test(text) ? Number(text) : null;
}
