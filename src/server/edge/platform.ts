import type { D1Database, ExecutionContext } from "@cloudflare/workers-types";

interface Platform {
  d1: D1Database;
  /** Menahan Worker tetap hidup sampai pekerjaan selesai, tanpa menunda jawaban. */
  waitUntil: (work: Promise<unknown>) => void;
  /** Satu objek per permintaan. */
  request: object;
}

// Kunci yang sama dengan `getCloudflareContext` milik OpenNext. Dibaca langsung agar versi
// Docker tidak membawa paket Cloudflare. Uji `npm run workers` gagal bila kunci ini berubah.
const CONTEXT = Symbol.for("__cloudflare-context__");

/** `null` di luar Cloudflare Workers, yaitu di Docker dan saat pengembangan. */
export function getPlatform(): Platform | null {
  const context = (globalThis as Record<symbol, unknown>)[CONTEXT] as { env?: { DB?: D1Database }; ctx?: ExecutionContext } | undefined;
  const { env, ctx } = context ?? {};
  if (!env?.DB || !ctx) return null;
  return { d1: env.DB, waitUntil: (work) => ctx.waitUntil(work), request: ctx };
}
