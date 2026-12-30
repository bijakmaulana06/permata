import type { D1Database, D1PreparedStatement, ScheduledController } from "@cloudflare/workers-types";

/**
 * Worker kecil di paket gratis Cloudflare, dengan dua tugas:
 * 1. Pintu ke D1 untuk web di Vercel. Hanya menerima permintaan yang membawa `D1_KEY`.
 * 2. Membangunkan web secara berkala, karena jadwal gratis Vercel hanya sekali sehari.
 */
interface Env {
  DB: D1Database;
  D1_KEY: string;
  CRON_SECRET: string;
}

interface Call {
  sql: string;
  params: unknown[];
}

/** Setiap berapa menit web dibangunkan selama semuanya normal. */
const INTERVAL = 5;

async function isSame(given: string, expected: string): Promise<boolean> {
  const digest = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([digest(given), digest(expected)]);
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0;
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (!env.D1_KEY || !(await isSame(request.headers.get("authorization") ?? "", `Bearer ${env.D1_KEY}`))) {
      return new Response(null, { status: 401 });
    }
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const { kind, calls } = (await request.json()) as { kind: "batch" | "raw"; calls: Call[] };
    try {
      const statements: D1PreparedStatement[] = calls.map(({ sql, params }) => env.DB.prepare(sql).bind(...params));
      if (kind === "raw") return Response.json(await statements[0].raw({ columnNames: true }));
      return Response.json((await env.DB.batch(statements)).map(({ results }) => results));
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.message : String(error) }, { status: 422 });
    }
  },

  async scheduled(event: ScheduledController, env: Env): Promise<void> {
    const state = await env.DB.prepare(`SELECT "mode", "manual", "webUrl" FROM "_State"`).first<{ mode: string; manual: number; webUrl: string | null }>();
    // Alamat web dicatat saat penyiapan pertama.
    if (!state?.webUrl) return;
    // Selama Supabase mati, pemulihannya diperiksa setiap menit.
    const isRecovering = state.mode === "cadangan" && !state.manual;
    if (!isRecovering && Math.floor(event.scheduledTime / 60_000) % INTERVAL !== 0) return;
    // Database lebih dulu, agar pengingat dikirim dari database yang benar.
    for (const job of ["database", "reminders"]) {
      const response = await fetch(new URL(`/api/cron/${job}`, state.webUrl), { method: "POST", headers: { authorization: `Bearer ${env.CRON_SECRET}` } });
      if (!response.ok) console.error(`Jadwal ${job} gagal`, response.status, (await response.text()).slice(0, 300));
    }
  },
};
export default worker;
