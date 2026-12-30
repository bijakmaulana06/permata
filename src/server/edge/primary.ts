import { Client, Pool, type PoolConfig } from "pg";
import { SUPABASE_CA } from "./supabase-ca";

const CONNECT_MS = 4_000;
/** Supabase yang membeku tidak memutus koneksi, jadi kueri diberi batas waktu. */
const QUERY_MS = 15_000;

/** Supabase memakai sertifikat buatannya sendiri, jadi akarnya dibawa agar tetap diperiksa. */
function primaryConfig(url: string): PoolConfig {
  const parsed = new URL(url);
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  const isSupabase = /\.supabase\.(com|co)$/.test(parsed.hostname);
  parsed.searchParams.delete("sslmode");
  parsed.searchParams.delete("pgbouncer");
  return {
    connectionString: parsed.toString(),
    ssl: isLocal ? false : isSupabase ? { ca: SUPABASE_CA } : true,
    connectionTimeoutMillis: CONNECT_MS,
  };
}

/** Beban sesaat, bukan Supabase mati. Memindahkan database justru memperburuk keadaan. */
const isOverload = (error: unknown) => (error as { code?: string })?.code === "53300";

/** Membuka koneksi pertama sekaligus memastikan Supabase menjawab. Dicoba dua kali. */
export async function openPool(url: string): Promise<Pool> {
  for (let attempt = 1; ; attempt += 1) {
    const pool = new Pool({ ...primaryConfig(url), max: 5, idleTimeoutMillis: 5_000, query_timeout: QUERY_MS });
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
  const client = new Client(primaryConfig(url));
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
