import type { D1Database } from "@cloudflare/workers-types";
import { PrismaPg } from "@prisma/adapter-pg";
import type { SqlDriverAdapter, SqlDriverAdapterFactory, SqlQuery } from "@prisma/driver-adapter-utils";
import { D1Adapter } from "./d1";
import { describeError, openPool } from "./primary";
import { openUrl, readState, switchToBackup } from "./state";

/** Memberi tahu bila ada data yang tersimpan di Supabase, agar salinannya segera dikirim ke D1. */
function watchWrites(adapter: SqlDriverAdapter, onWrite: () => void): SqlDriverAdapter {
  const note = (query: SqlQuery) => {
    if (/^\s*(INSERT|UPDATE|DELETE)\b/i.test(query.sql)) onWrite();
  };
  return new Proxy(adapter, {
    get(target, key) {
      if (key === "queryRaw" || key === "executeRaw") {
        return async (query: SqlQuery) => {
          const result = await target[key](query);
          note(query);
          return result;
        };
      }
      if (key === "startTransaction") {
        return async (...args: Parameters<SqlDriverAdapter["startTransaction"]>) => {
          const tx = await target.startTransaction(...args);
          const commit = tx.commit.bind(tx);
          tx.commit = async () => {
            await commit();
            onWrite();
          };
          return tx;
        };
      }
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/**
 * Memilih database saat koneksi pertama dibuka: Supabase bila menjawab, D1 bila tidak.
 * Satu permintaan memakai satu database sampai selesai.
 */
export function createRouter(d1: D1Database, onWrite: () => void): SqlDriverAdapterFactory {
  return {
    provider: "postgres",
    adapterName: "permata-router",
    async connect() {
      const state = await readState(d1);
      if (state.mode !== "supabase") return new D1Adapter(d1, state.mode);
      try {
        const pool = await openPool(openUrl(state));
        return watchWrites(await new PrismaPg(pool, { disposeExternalPool: true }).connect(), onWrite);
      } catch (error) {
        if ((error as { isOverload?: boolean }).isOverload) throw error;
        await switchToBackup(d1, describeError(error));
        return new D1Adapter(d1, "cadangan");
      }
    },
  };
}
