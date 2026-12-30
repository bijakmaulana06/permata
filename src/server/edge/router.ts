import type { D1Database } from "@cloudflare/workers-types";
import { PrismaPg } from "@prisma/adapter-pg";
import type { SqlDriverAdapter, SqlDriverAdapterFactory, SqlQuery, SqlResultSet, Transaction } from "@prisma/driver-adapter-utils";
import { D1Adapter, DatabaseBusyError } from "./d1";
import { describeError, openPool } from "./primary";
import { openUrl, readState, switchToBackup, type State } from "./state";

/** Selama ini keadaan yang sudah dibaca dianggap masih berlaku. */
const STATE_MS = 3_000;
/** Setelah diam selama ini, Supabase disapa dulu sebelum dipakai. */
const IDLE_MS = 5_000;
const PING_MS = 4_000;

interface Primary {
  url: string;
  adapter: SqlDriverAdapter;
  ping: () => Promise<unknown>;
  usedAt: number;
}

const isWrite = (sql: string) => /^\s*(INSERT|UPDATE|DELETE)\b/i.test(sql);

/** Koneksi baru gagal dibuka, sehingga kuerinya pasti belum terkirim. */
const isUnsent = (error: unknown) => {
  const { cause } = error as { cause?: { kind?: string } };
  return cause?.kind === "DatabaseNotReachable" || /ECONNREFUSED|ENOTFOUND|timeout exceeded when trying to connect/i.test(String(error));
};

/** Kesalahan pada isi kueri, misalnya nilai unik yang sudah dipakai, bukan tanda database mati. */
const isQueryFault = (error: unknown) => /^(0A|2[1-5]|40|42|P0)/.test((error as { cause?: { originalCode?: string } }).cause?.originalCode ?? "");

/**
 * Memilih database untuk setiap kueri atau transaksi: Supabase bila menjawab, D1 bila tidak.
 * Satu proses melayani banyak permintaan, jadi keadaan dan koneksinya dipakai bersama.
 */
class Router implements SqlDriverAdapter {
  readonly provider = "postgres" as const;
  readonly adapterName = "permata-router";
  private state?: { value: State; at: number };
  private primary?: Promise<Primary>;

  constructor(
    private readonly d1: D1Database,
    private readonly onWrite: () => void,
  ) {}

  private async readState(): Promise<State> {
    if (this.state && Date.now() - this.state.at < STATE_MS) return this.state.value;
    try {
      this.state = { value: await readState(this.d1), at: Date.now() };
    } catch (error) {
      // Cadangan yang mati tidak boleh ikut mematikan Supabase.
      if (this.state?.value.mode !== "supabase") throw error;
      this.state.at = Date.now();
    }
    return this.state.value;
  }

  private async open(url: string): Promise<Primary> {
    const pool = await openPool(url);
    const adapter = await new PrismaPg(pool, { disposeExternalPool: true }).connect();
    const ping = () =>
      Promise.race([pool.query("SELECT 1"), new Promise((_, reject) => setTimeout(() => reject(new Error("Supabase timeout")), PING_MS))]);
    return { url, adapter, ping, usedAt: Date.now() };
  }

  private async drop() {
    const old = this.primary;
    this.primary = undefined;
    void old?.then(({ adapter }) => adapter.dispose()).catch(() => {});
  }

  /** Koneksi yang pasti baru saja menjawab. Bila koneksi lama putus, dibuka sekali lagi. */
  private async connectPrimary(url: string, isSuspect = false): Promise<Primary> {
    const current = await this.primary?.catch(() => undefined);
    if (current?.url === url) {
      if (!isSuspect && Date.now() - current.usedAt < IDLE_MS) return current;
      try {
        await current.ping();
        current.usedAt = Date.now();
        return current;
      } catch {
        if ((await this.primary?.catch(() => undefined)) === current) await this.drop();
      }
    } else if (current) await this.drop();
    this.primary ??= this.open(url);
    try {
      return await this.primary;
    } catch (error) {
      this.primary = undefined;
      throw error;
    }
  }

  private async pick(isSuspect = false): Promise<{ adapter: SqlDriverAdapter; primary?: Primary }> {
    const state = await this.readState();
    if (state.mode !== "supabase") return { adapter: new D1Adapter(this.d1, state.mode) };
    try {
      const primary = await this.connectPrimary(openUrl(state), isSuspect);
      return { adapter: primary.adapter, primary };
    } catch (error) {
      if ((error as { isOverload?: boolean }).isOverload) throw error;
      await switchToBackup(this.d1, describeError(error));
      this.state = undefined;
      const { mode } = await this.readState();
      if (mode === "supabase") throw error;
      return { adapter: new D1Adapter(this.d1, mode) };
    }
  }

  /**
   * `canRepeat`: kueri baca dan pembukaan transaksi, yang aman diulang. Penulisan hanya
   * diulang bila pasti belum tersimpan.
   */
  private async run<T>(canRepeat: boolean, work: (adapter: SqlDriverAdapter) => Promise<T>): Promise<{ result: T; isPrimary: boolean }> {
    const { adapter, primary } = await this.pick();
    try {
      const result = await work(adapter);
      if (primary) primary.usedAt = Date.now();
      return { result, isPrimary: Boolean(primary) };
    } catch (error) {
      if (primary ? isQueryFault(error) : !(error instanceof DatabaseBusyError)) throw error;
      this.state = undefined;
      const next = await this.pick(true);
      const isSafe = primary ? canRepeat || isUnsent(error) : Boolean(next.primary);
      if (!isSafe) throw error;
      return { result: await work(next.adapter), isPrimary: Boolean(next.primary) };
    }
  }

  private async perform<T>(query: SqlQuery, work: (adapter: SqlDriverAdapter) => Promise<T>): Promise<T> {
    const { result, isPrimary } = await this.run(/^\s*SELECT\b/i.test(query.sql), work);
    if (isPrimary && isWrite(query.sql)) this.onWrite();
    return result;
  }

  queryRaw(query: SqlQuery): Promise<SqlResultSet> {
    return this.perform(query, (adapter) => adapter.queryRaw(query));
  }

  executeRaw(query: SqlQuery): Promise<number> {
    return this.perform(query, (adapter) => adapter.executeRaw(query));
  }

  async startTransaction(...args: Parameters<SqlDriverAdapter["startTransaction"]>): Promise<Transaction> {
    const { result: tx, isPrimary } = await this.run(true, (adapter) => adapter.startTransaction(...args));
    if (isPrimary) {
      const commit = tx.commit.bind(tx);
      tx.commit = async () => {
        await commit();
        this.onWrite();
      };
    }
    return tx;
  }

  async executeScript(): Promise<void> {
    throw new Error("Skrip SQL tidak dijalankan lewat adaptor ini.");
  }

  /** Batas yang berlaku di kedua database. */
  getConnectionInfo() {
    return { maxBindValues: 2000, supportsRelationJoins: false };
  }

  async dispose() {
    await this.drop();
  }
}

export function createRouter(d1: D1Database, onWrite: () => void): SqlDriverAdapterFactory {
  return { provider: "postgres", adapterName: "permata-router", connect: async () => new Router(d1, onWrite) };
}
