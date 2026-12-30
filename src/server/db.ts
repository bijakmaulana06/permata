import { PrismaPg } from "@prisma/adapter-pg";
import type { SqlDriverAdapterFactory } from "@prisma/driver-adapter-utils";
import { PrismaClient } from "@/generated/prisma/client";
import { getPlatform } from "./edge/platform";
import { createRouter } from "./edge/router";
import { pushChanges } from "./edge/sync";

export function createDb(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL belum diatur.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** Database Workers berada di seberang jaringan, jadi transaksinya diberi waktu lebih lama. */
export const createEdgeDb = (adapter: SqlDriverAdapterFactory) =>
  new PrismaClient({ adapter, transactionOptions: { maxWait: 12_000, timeout: 30_000 } });

export type Db = PrismaClient;
/** Klien di dalam `db.$transaction(async (tx) => …)`. */
export type Tx = Omit<Db, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

const globalStore = globalThis as unknown as { permataDb?: Db };
const perRequest = new WeakMap<object, Db>();
const COPY_DELAY_MS = 800;

/**
 * Di Docker: satu kolam koneksi per proses. Di Workers: satu klien per permintaan, karena
 * koneksi tidak boleh dipakai lintas permintaan.
 */
export function getDb(): Db {
  const platform = getPlatform();
  if (!platform) return (globalStore.permataDb ??= createDb());

  const { d1, request, waitUntil } = platform;
  let db = perRequest.get(request);
  if (!db) {
    let isCopying = false;
    const copy = async () => {
      // Menunggu sebentar agar beberapa penulisan terkirim dalam satu salinan.
      await new Promise((resolve) => setTimeout(resolve, COPY_DELAY_MS));
      isCopying = false;
      await pushChanges(d1);
    };
    db = createEdgeDb(
      createRouter(d1, () => {
        if (isCopying) return;
        isCopying = true;
        // Bila gagal, perubahan tetap tercatat di Supabase dan dikirim oleh jadwal tiap menit.
        waitUntil(copy().catch((error) => console.error("Salinan ke D1 tertunda", error)));
      }),
    );
    perRequest.set(request, db);
  }
  return db;
}
