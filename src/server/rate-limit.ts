import { createHash } from "node:crypto";
import { getPlatform } from "./edge/platform";

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Pembatas percobaan. Di Docker cukup di memori karena hanya ada satu proses. Vercel
 * menjalankan beberapa proses sekaligus, jadi hitungannya disimpan di D1.
 */
export function createRateLimiter(name: string, limit: number, windowMs: number, maxKeys = 10_000) {
  const buckets = new Map<string, Bucket>();

  function isAllowedHere(key: string, now: number): boolean {
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      if (buckets.size >= maxKeys) {
        for (const [oldKey, old] of buckets) if (old.resetAt <= now) buckets.delete(oldKey);
        if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value!);
      }
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= limit;
  }

  return async function isAllowed(key: string, now = Date.now()): Promise<boolean> {
    const platform = getPlatform();
    if (!platform) return isAllowedHere(key, now);
    // Kunci memuat email dan alamat IP, jadi hanya sidiknya yang disimpan.
    const id = createHash("sha256").update(`${name}|${key}`).digest("base64url");
    const row = await platform.d1
      .prepare(
        `INSERT INTO "_Limit" ("key", "count", "resetAt") VALUES (?1, 1, ?2)
         ON CONFLICT ("key") DO UPDATE SET
           "count" = CASE WHEN "resetAt" <= ?3 THEN 1 ELSE "count" + 1 END,
           "resetAt" = CASE WHEN "resetAt" <= ?3 THEN ?2 ELSE "resetAt" END
         RETURNING "count"`,
      )
      .bind(id, now + windowMs, now)
      .first<{ count: number }>()
      .catch(() => undefined);
    // Bila D1 tidak terjangkau, setiap proses menghitung sendiri.
    if (row === undefined) return isAllowedHere(key, now);
    return (row?.count ?? 1) <= limit;
  };
}
