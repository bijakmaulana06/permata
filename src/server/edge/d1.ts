import type { D1Database, D1PreparedStatement, D1Result } from "@cloudflare/workers-types";
import {
  DriverAdapterError,
  type MappedError,
  type SqlDriverAdapter,
  type SqlQuery,
  type SqlResultSet,
  type Transaction,
} from "@prisma/driver-adapter-utils";
import { toResultSet, translate } from "./dialect";
import { TABLES } from "./schema";

/**
 * D1 tidak mengenal transaksi interaktif: adaptor resmi Prisma mengabaikannya. Di sini
 * transaksi dibangun dari dua bagian. `_State.lockHolder` memastikan hanya satu penulis,
 * dan trigger mencatat isi lama setiap baris di `_Change`, sehingga transaksi yang gagal
 * atau terputus dapat dikembalikan. Catatan yang sama dipakai untuk mengisi Supabase.
 */
export type D1Mode = "d1" | "cadangan";

const LOCK_MS = 30_000;
const WAIT_MS = 10_000;
const BUSY = "NOT NULL constraint failed: _Guard.ok";

export class DatabaseBusyError extends Error {
  constructor() {
    super("Database sedang sibuk atau berpindah. Coba lagi sebentar lagi.");
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const isGuardFailure = (error: unknown) => error instanceof Error && error.message.includes(BUSY);

/** Menggagalkan seluruh `batch` bila syaratnya tidak terpenuhi. */
export function guard(db: D1Database, condition: string, ...params: (string | number)[]): D1PreparedStatement {
  return db
    .prepare(`INSERT OR REPLACE INTO "_Guard" ("id", "ok") VALUES (1, (SELECT CASE WHEN ${condition} THEN 1 END FROM "_State"))`)
    .bind(...params);
}

function mapError(error: unknown): MappedError & { originalMessage?: string } {
  const message = error instanceof Error ? error.message : String(error);
  const fields = (text: string) => ({ fields: text.split(", ").map((name) => name.split(".").at(-1)!.replace(/:.*$/, "").trim()) });
  const unique = message.match(/UNIQUE constraint failed: ([^:]+)/);
  if (unique) {
    return { kind: "UniqueConstraintViolation", constraint: fields(unique[1]), table: unique[1].split(".")[0], originalMessage: message };
  }
  const missing = message.match(/NOT NULL constraint failed: ([^:]+)/);
  if (missing) return { kind: "NullConstraintViolation", constraint: fields(missing[1]), originalMessage: message };
  if (message.includes("FOREIGN KEY constraint failed")) return { kind: "ForeignKeyConstraintViolation", originalMessage: message };
  return { kind: "sqlite", extendedCode: 1, message, originalMessage: message };
}

const fail = (error: unknown): never => {
  if (error instanceof DatabaseBusyError || error instanceof DriverAdapterError) throw error;
  throw new DriverAdapterError(mapError(error));
};

/** Mengambil kunci tulis. Pemegang yang mati di tengah jalan dibatalkan lebih dulu. */
export async function acquireLock(db: D1Database, holder: string, mode: D1Mode, lockMs = LOCK_MS): Promise<void> {
  const giveUpAt = Date.now() + WAIT_MS;
  for (;;) {
    const taken = await db
      .prepare(`UPDATE "_State" SET "lockHolder" = ?1, "lockUntil" = ?2 WHERE "lockHolder" IS NULL AND "mode" = ?3 RETURNING 1`)
      .bind(holder, Date.now() + lockMs, mode)
      .all();
    if (taken.results.length > 0) return;
    const state = await db.prepare(`SELECT "mode", "lockHolder", "lockUntil" FROM "_State"`).first<{ mode: string; lockHolder: string | null; lockUntil: number }>();
    if (!state || state.mode !== mode || Date.now() > giveUpAt) throw new DatabaseBusyError();
    if (state.lockHolder && state.lockUntil < Date.now()) await undo(db, state.lockHolder, state.lockUntil);
    else await sleep(30 + Math.random() * 60);
  }
}

const release = (db: D1Database) => db.prepare(`UPDATE "_State" SET "lockHolder" = NULL, "lockUntil" = 0`);
/** Tanpa Supabase tidak ada yang perlu dikirim, jadi catatan langsung dibuang. */
const forget = (db: D1Database, tx: string) =>
  db.prepare(`DELETE FROM "_Change" WHERE "tx" = ?1 AND (SELECT "mode" FROM "_State") = 'd1'`).bind(tx);

/** Mengembalikan semua perubahan satu transaksi, lalu melepas kuncinya. */
async function undo(db: D1Database, holder: string, lockUntil?: number): Promise<void> {
  const { results } = await db
    .prepare(`SELECT "tbl", "pk", "op", "old" FROM "_Change" WHERE "tx" = ?1 ORDER BY "seq" DESC`)
    .bind(holder)
    .all<{ tbl: string; pk: string; op: "I" | "U" | "D"; old: string | null }>();
  const statements = results.map(({ tbl, pk, op, old }) => {
    const { columns, pk: keys } = TABLES[tbl];
    const names = Object.keys(columns);
    if (op === "I") {
      return db
        .prepare(`DELETE FROM "${tbl}" WHERE ${keys.map((key, i) => `"${key}" = json_extract(?1, '$[${i}]')`).join(" AND ")}`)
        .bind(pk);
    }
    const from = `SELECT ${names.map((name) => `json_extract(?1, '$."${name}"')`).join(", ")}`;
    const rest = names.filter((name) => !keys.includes(name));
    const conflict = rest.length > 0 ? `DO UPDATE SET ${rest.map((name) => `"${name}" = excluded."${name}"`).join(", ")}` : "DO NOTHING";
    return db
      .prepare(
        `INSERT INTO "${tbl}" (${names.map((name) => `"${name}"`).join(", ")}) ${from} WHERE true
         ON CONFLICT (${keys.map((key) => `"${key}"`).join(", ")}) ${conflict}`,
      )
      .bind(old);
  });
  try {
    await db.batch([
      lockUntil === undefined ? guard(db, `"lockHolder" = ?1`, holder) : guard(db, `"lockHolder" = ?1 AND "lockUntil" = ?2`, holder, lockUntil),
      db.prepare("PRAGMA defer_foreign_keys = on"),
      db.prepare(`UPDATE "_State" SET "capture" = 0`),
      ...statements,
      db.prepare(`DELETE FROM "_Change" WHERE "tx" = ?1`).bind(holder),
      db.prepare(`UPDATE "_State" SET "capture" = 1`),
      release(db),
    ]);
  } catch (error) {
    // Kunci sudah berpindah tangan, artinya penulis lain sudah membatalkannya.
    if (!isGuardFailure(error)) throw error;
  }
}

function fromBatch(sql: string, result: D1Result): SqlResultSet {
  const rows = result.results as Record<string, unknown>[];
  return toResultSet(sql, rows.length > 0 ? Object.keys(rows[0]) : [], rows.map((row) => Object.values(row)));
}

const EMPTY: SqlResultSet = { columnNames: [], columnTypes: [], rows: [] };

abstract class D1Queryable {
  readonly provider = "postgres" as const;
  readonly adapterName = "permata-d1";
  constructor(
    protected readonly db: D1Database,
    protected readonly mode: D1Mode,
  ) {}

  protected abstract write(statement: D1PreparedStatement): Promise<D1Result>;
  protected abstract lock(): Promise<void>;

  private async perform(query: SqlQuery): Promise<SqlResultSet> {
    try {
      const { sql, params, kind } = translate(query);
      if (kind === "lock") {
        await this.lock();
        return EMPTY;
      }
      const statement = this.db.prepare(sql).bind(...params);
      if (kind === "write") return fromBatch(sql, await this.write(statement));
      const [names, ...rows] = await statement.raw({ columnNames: true });
      return toResultSet(sql, names, rows as unknown[][]);
    } catch (error) {
      return fail(error);
    }
  }

  queryRaw(query: SqlQuery): Promise<SqlResultSet> {
    return this.perform(query);
  }

  async executeRaw(query: SqlQuery): Promise<number> {
    return (await this.perform(query)).rows.length;
  }
}

class D1Transaction extends D1Queryable implements Transaction {
  readonly options = { usePhantomQuery: true };
  private readonly holder = crypto.randomUUID();
  private isLocked = false;

  /** Kunci baru diambil saat menulis atau mengunci, sama seperti kunci baris PostgreSQL. */
  protected async lock() {
    if (this.isLocked) return;
    await acquireLock(this.db, this.holder, this.mode);
    this.isLocked = true;
  }

  protected async write(statement: D1PreparedStatement) {
    await this.lock();
    try {
      const results = await this.db.batch([
        guard(this.db, `"lockHolder" = ?1 AND "mode" = ?2`, this.holder, this.mode),
        this.db.prepare(`UPDATE "_State" SET "lockUntil" = ?1`).bind(Date.now() + LOCK_MS),
        statement,
      ]);
      return results[2];
    } catch (error) {
      throw isGuardFailure(error) ? new DatabaseBusyError() : error;
    }
  }

  async commit() {
    if (!this.isLocked) return;
    try {
      await this.db.batch([guard(this.db, `"lockHolder" = ?1`, this.holder), forget(this.db, this.holder), release(this.db)]);
    } catch (error) {
      throw isGuardFailure(error) ? new DatabaseBusyError() : error;
    }
  }

  async rollback() {
    if (this.isLocked) await undo(this.db, this.holder);
  }
}

export class D1Adapter extends D1Queryable implements SqlDriverAdapter {
  protected async lock() {}

  /** Penulisan tunggal: ambil kunci, tulis, dan lepas dalam satu `batch` yang utuh. */
  protected async write(statement: D1PreparedStatement) {
    const holder = crypto.randomUUID();
    const giveUpAt = Date.now() + WAIT_MS;
    for (;;) {
      try {
        const results = await this.db.batch([
          guard(this.db, `"lockHolder" IS NULL AND "mode" = ?1`, this.mode),
          this.db.prepare(`UPDATE "_State" SET "lockHolder" = ?1`).bind(holder),
          statement,
          forget(this.db, holder),
          release(this.db),
        ]);
        return results[2];
      } catch (error) {
        if (!isGuardFailure(error)) throw error;
        if (Date.now() > giveUpAt) throw new DatabaseBusyError();
        // Menunggu giliran, sekaligus membatalkan pemegang kunci yang mati.
        await acquireLock(this.db, holder, this.mode);
        await release(this.db).run();
      }
    }
  }

  async startTransaction(): Promise<Transaction> {
    return new D1Transaction(this.db, this.mode);
  }

  async executeScript(): Promise<void> {
    throw new Error("Skrip SQL tidak dijalankan lewat adaptor ini.");
  }

  getConnectionInfo() {
    return { maxBindValues: 2000, supportsRelationJoins: false };
  }

  async dispose() {}
}
