const key = (classId: string) => `permata-sisi-${classId}`;

/** Sisi yang menyala sejak kunjungan terakhir. Kunjungan pertama tidak merayakan apa pun. */
export function newlyLit(seen: readonly number[] | null, lit: readonly number[]): number[] {
  return seen === null ? [] : lit.filter((n) => !seen.includes(n));
}

export function readSeen(classId: string): number[] | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key(classId)) ?? "null");
    return Array.isArray(value) ? value.filter((n) => typeof n === "number") : null;
  } catch {
    return null;
  }
}

export function writeSeen(classId: string, lit: readonly number[]): void {
  try {
    localStorage.setItem(key(classId), JSON.stringify(lit));
  } catch {
    // Penyimpanan diblokir: perayaan dilewati, halaman tetap bekerja.
  }
}
