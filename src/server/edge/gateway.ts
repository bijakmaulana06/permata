import type { D1Database } from "@cloudflare/workers-types";

/** D1 lewat Worker kecil di `cadangan/worker.ts`, karena web berjalan di luar Cloudflare. */
const TIMEOUT_MS = 30_000;

interface Call {
  sql: string;
  params: unknown[];
}

class Statement {
  constructor(
    private readonly send: Send,
    readonly sql: string,
    readonly params: unknown[] = [],
  ) {}

  bind(...params: unknown[]) {
    return new Statement(this.send, this.sql, params);
  }
  async all() {
    const [results] = (await this.send("batch", [this])) as unknown[][];
    return { success: true, results, meta: {} };
  }
  run() {
    return this.all();
  }
  async first() {
    return (await this.all()).results[0] ?? null;
  }
  /** Selalu dengan nama kolom di baris pertama. */
  raw() {
    return this.send("raw", [this]);
  }
}

type Send = (kind: "batch" | "raw", calls: Call[]) => Promise<unknown>;

function createSend(url: string, key: string): Send {
  return async (kind, calls) => {
    const body = JSON.stringify({ kind, calls: calls.map(({ sql, params }) => ({ sql, params })) });
    const post = () =>
      fetch(url, {
        method: "POST",
        cache: "no-store",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    // Hanya bacaan yang aman diulang: penulisan yang jawabannya hilang mungkin sudah tersimpan.
    const isRead = calls.every(({ sql }) => /^\s*SELECT\b/i.test(sql));
    const response = await post().catch((error) => {
      if (isRead) return post();
      throw error;
    });
    if (response.ok) return response.json();
    if (response.status !== 422) throw new Error(`Worker cadangan menjawab ${response.status}.`);
    throw new Error(((await response.json()) as { error: string }).error);
  };
}

export function openGateway(url: string, key: string): D1Database {
  const send = createSend(url, key);
  const db = {
    prepare: (sql: string) => new Statement(send, sql),
    batch: async (statements: Statement[]) => ((await send("batch", statements)) as unknown[][]).map((results) => ({ success: true, results, meta: {} })),
  };
  return db as unknown as D1Database;
}
