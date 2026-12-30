import type { D1Database } from "@cloudflare/workers-types";
import { settingsSecret } from "../auth-secret";
import { getEnv } from "../env";
import { open, seal } from "../secret-box";

/**
 * `d1`: Supabase belum disambungkan, semua data di D1.
 * `supabase`: Supabase utama, D1 menerima salinan.
 * `cadangan`: Supabase tidak terjangkau, D1 menerima bacaan dan tulisan.
 */
export type Mode = "d1" | "supabase" | "cadangan";

export interface State {
  mode: Mode;
  schema: string;
  primaryUrl: string | null;
  since: number;
  healthy: number;
  manual: number;
  lastError: string | null;
  lastCheckAt: number | null;
  lastCopyAt: number | null;
  lastCronAt: number | null;
}

/** Selama ini setiap proses menganggap keadaan yang sudah dibaca masih berlaku. */
export const STATE_MS = 3_000;

export async function readState(d1: D1Database): Promise<State> {
  const state = await d1.prepare(`SELECT * FROM "_State"`).first<State>();
  if (!state) throw new Error("Tabel D1 belum disiapkan.");
  return state;
}

const URL_KEY = "SUPABASE_URL";
export const sealUrl = (url: string) => seal(settingsSecret(), URL_KEY, url);

export function openUrl(state: Pick<State, "primaryUrl">): string {
  const url = state.primaryUrl && open(settingsSecret(), URL_KEY, state.primaryUrl);
  if (!url) throw new Error("Alamat Supabase tidak terbaca. Isi ulang di halaman Developer.");
  return url;
}

/** Alamat yang dibangunkan jadwal di `cadangan/worker.ts`. */
export async function rememberWebUrl(d1: D1Database): Promise<void> {
  const url = getEnv().APP_URL;
  await d1.prepare(`UPDATE "_State" SET "webUrl" = ?1 WHERE "webUrl" IS NOT ?1`).bind(url).run();
}

export const addEvent = (d1: D1Database, text: string) =>
  d1.prepare(`INSERT INTO "_Event" ("at", "text") VALUES (?1, ?2)`).bind(Date.now(), text);

/** Hanya permintaan pertama yang benar-benar memindahkan; sisanya tidak mengubah apa pun. */
export async function switchToBackup(d1: D1Database, reason: string, isManual = false): Promise<boolean> {
  const { results } = await d1
    .prepare(
      `UPDATE "_State" SET "mode" = 'cadangan', "since" = ?1, "healthy" = 0, "manual" = ?2, "lastError" = ?3, "lastCheckAt" = ?1
       WHERE "mode" = 'supabase' RETURNING 1`,
    )
    .bind(Date.now(), isManual ? 1 : 0, reason.slice(0, 300))
    .all();
  if (results.length === 0) return false;
  await addEvent(d1, isManual ? "Dipindahkan ke D1 secara manual." : `Supabase tidak terjangkau. Web memakai D1. Sebab: ${reason.slice(0, 200)}`).run();
  return true;
}
