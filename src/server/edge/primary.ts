import { Client, Pool, type PoolConfig } from "pg";

const CONNECT_MS = 4_000;

/**
 * Koneksi ke Supabase. Workers tidak menerima sertifikat buatan Supabase, sehingga butuh
 * perantara: `DB_BRIDGE` di Workers lokal (scripts/supabase-bridge.mjs).
 */
async function primaryConfig(url: string): Promise<PoolConfig> {
  const parsed = new URL(url);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("pgbouncer");
  let ssl = !isLocal;
  const bridge = process.env.DB_BRIDGE;
  if (!isLocal && bridge) {
    const response = await fetch(`${bridge}/?host=${encodeURIComponent(parsed.hostname)}&port=${parsed.port || "5432"}`);
    if (!response.ok) throw new Error("Jembatan Supabase lokal menolak alamat ini.");
    parsed.hostname = "127.0.0.1";
    parsed.port = await response.text();
    ssl = false;
  }
  return { connectionString: parsed.toString(), ssl, connectionTimeoutMillis: CONNECT_MS };
}

/** Beban sesaat, bukan Supabase mati. Memindahkan database justru memperburuk keadaan. */
const isOverload = (error: unknown) => (error as { code?: string })?.code === "53300";

/** Membuka koneksi pertama sekaligus memastikan Supabase menjawab. Dicoba dua kali. */
export async function openPool(url: string): Promise<Pool> {
  for (let attempt = 1; ; attempt += 1) {
    const pool = new Pool({ ...(await primaryConfig(url)), max: 4, idleTimeoutMillis: 5_000 });
    pool.on("error", () => {});
    try {
      (await pool.connect()).release();
      return pool;
    } catch (error) {
      await pool.end().catch(() => {});
      if (attempt >= 2 || isOverload(error)) throw Object.assign(error as Error, { isOverload: isOverload(error) });
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }
}

export async function withClient<T>(url: string, run: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client(await primaryConfig(url));
  client.on("error", () => {});
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end().catch(() => {});
  }
}

export const describeError = (error: unknown) => {
  const { message, code } = (error ?? {}) as { message?: string; code?: string };
  return [code, message || String(error)].filter(Boolean).join(": ");
};
