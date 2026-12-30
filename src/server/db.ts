import type { D1Database } from "@cloudflare/workers-types";
import type { SqlDriverAdapterFactory } from "@prisma/driver-adapter-utils";
import { after } from "next/server";
import { PrismaClient } from "@/generated/prisma/client";
import { createDb } from "./db-client";
import { getPlatform } from "./edge/platform";
import { createRouter } from "./edge/router";
import { pushChanges } from "./edge/sync";

/** Supabase dan D1 berada di seberang jaringan, jadi transaksinya diberi waktu lebih lama. */
export const createEdgeDb = (adapter: SqlDriverAdapterFactory) =>
  new PrismaClient({ adapter, transactionOptions: { maxWait: 12_000, timeout: 30_000 } });

export { createDb };

export type Db = PrismaClient;
/** Klien di dalam `db.$transaction(async (tx) => …)`. */
export type Tx = Omit<Db, "$connect" | "$disconnect" | "$on" | "$transaction" | "$extends">;

const globalStore = globalThis as unknown as { permataDb?: Db };
const COPY_DELAY_MS = 800;

/** Mengirim perubahan ke D1 setelah halaman dijawab, tanpa membuat pengunjung menunggu. */
function createCopier(d1: D1Database): () => void {
  let isWaiting = false;
  const copy = async () => {
    // Menunggu sebentar agar beberapa penulisan terkirim dalam satu salinan.
    await new Promise((resolve) => setTimeout(resolve, COPY_DELAY_MS));
    isWaiting = false;
    // Bila gagal, perubahan tetap tercatat di Supabase dan dikirim oleh jadwal berikutnya.
    await pushChanges(d1).catch((error) => console.error("Salinan ke D1 tertunda", error));
  };
  return () => {
    if (isWaiting) return;
    isWaiting = true;
    try {
      after(copy);
    } catch {
      // Di luar permintaan web, misalnya di skrip.
      void copy();
    }
  };
}

/** Satu klien per proses. Di Vercel, klien itu memilih sendiri antara Supabase dan D1. */
export function getDb(): Db {
  const platform = getPlatform();
  return (globalStore.permataDb ??= platform ? createEdgeDb(createRouter(platform.d1, createCopier(platform.d1))) : createDb());
}
