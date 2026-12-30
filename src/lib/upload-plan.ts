/** Aturan unggahan produk tim. Murni, dipakai browser dan server. */

export const MiB = 1024 * 1024;
export const MAX_PRODUCT_BYTES = 200 * MiB;
/** S3 dan R2 mensyaratkan bagian ≥ 5 MiB (kecuali terakhir) dan berukuran sama. */
export const PART_SIZE = 10 * MiB;

export function partCount(sizeBytes: number, partSize = PART_SIZE): number {
  return Math.ceil(sizeBytes / partSize);
}

export function partLength(partNumber: number, sizeBytes: number, partSize = PART_SIZE): number {
  const total = partCount(sizeBytes, partSize);
  if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > total) {
    throw new RangeError("Nomor bagian berada di luar berkas.");
  }
  return partNumber === total ? sizeBytes - (total - 1) * partSize : partSize;
}

export function missingParts(
  uploaded: readonly { partNumber: number; size: number }[],
  sizeBytes: number,
  partSize = PART_SIZE,
): number[] {
  const bySize = new Map(uploaded.map((part) => [part.partNumber, part.size]));
  return Array.from({ length: partCount(sizeBytes, partSize) }, (_, i) => i + 1).filter(
    (n) => bySize.get(n) !== partLength(n, sizeBytes, partSize),
  );
}

/** Nama aman untuk kunci objek. Nama asli tetap disimpan di database. */
export function safeObjectName(fileName: string): string {
  const cleaned = fileName
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^[-.]+|[-.]+$/g, "");
  return cleaned.slice(-100) || "berkas";
}
