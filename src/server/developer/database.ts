import { AccessError, type CurrentUser } from "@/server/access";
import { changePrimaryUrl, connectPrimary, type ConnectResult } from "@/server/edge/connect";
import { getPlatform } from "@/server/edge/platform";
import { describeError } from "@/server/edge/primary";
import { TABLES } from "@/server/edge/schema";
import { openUrl, readState, rememberWebUrl, switchToBackup, type Mode } from "@/server/edge/state";
import { pushChanges, restoreToPrimary } from "@/server/edge/sync";
import { supabaseUrlSchema } from "@/lib/supabase-url";
import { assertDeveloper } from "./services";

export interface DatabaseView {
  mode: Mode;
  /** Hanya nama server. Kata sandi tidak pernah ditampilkan. */
  host: string | null;
  isManual: boolean;
  since: Date | null;
  lastError: string | null;
  lastCheckAt: Date | null;
  lastCopyAt: Date | null;
  waiting: number;
  events: { id: number; at: Date; text: string }[];
  conflicts: { id: number; at: Date; table: string; columns: string[]; isDeleted: boolean }[];
}

const date = (value: number | null) => (value ? new Date(value) : null);

function requireD1() {
  const platform = getPlatform();
  if (!platform) throw new AccessError(404, "Halaman ini hanya berlaku saat web memakai Supabase dan D1.");
  return platform.d1;
}

export async function getDatabaseView(user: CurrentUser): Promise<DatabaseView> {
  assertDeveloper(user);
  const d1 = requireD1();
  await rememberWebUrl(d1);
  const state = await readState(d1);
  const [events, conflicts, waiting] = await Promise.all([
    d1.prepare(`SELECT * FROM "_Event" ORDER BY "id" DESC LIMIT 20`).all<{ id: number; at: number; text: string }>(),
    d1
      .prepare(`SELECT "id", "at", "tbl", "kept", "lost" FROM "_Conflict" ORDER BY "id" DESC LIMIT 50`)
      .all<{ id: number; at: number; tbl: string; kept: string | null; lost: string }>(),
    d1.prepare(`SELECT count(*) n FROM (SELECT DISTINCT "tbl", "pk" FROM "_Change")`).first<{ n: number }>(),
  ]);
  let host: string | null = null;
  try {
    host = state.primaryUrl ? new URL(openUrl(state)).hostname : null;
  } catch {
    host = "Tidak terbaca, isi ulang";
  }
  return {
    mode: state.mode,
    host,
    isManual: state.manual === 1,
    since: date(state.since),
    lastError: state.lastError,
    lastCheckAt: date(state.lastCheckAt),
    lastCopyAt: date(state.lastCopyAt),
    waiting: waiting?.n ?? 0,
    events: events.results.map((event) => ({ ...event, at: new Date(event.at) })),
    // Isi baris tidak ditampilkan: Developer tidak berhak membaca data mahasiswa.
    conflicts: conflicts.results.map(({ id, at, tbl, kept, lost }) => {
      const before = JSON.parse(lost) as Record<string, unknown>;
      const after = kept ? (JSON.parse(kept) as Record<string, unknown>) : null;
      const columns = after ? Object.keys(TABLES[tbl]?.columns ?? {}).filter((name) => JSON.stringify(before[name]) !== JSON.stringify(after[name])) : [];
      return { id, at: new Date(at), table: tbl, columns, isDeleted: !after };
    }),
  };
}

export function parseUrl(value: string): string {
  const result = supabaseUrlSchema.safeParse(value);
  if (!result.success) throw new AccessError(422, result.error.issues[0].message);
  return result.data;
}

/** Pesan galat PostgreSQL yang paling sering muncul saat menyambungkan. */
function explain(reason: string): string {
  if (reason.includes("28P01") || /password authentication/i.test(reason)) return "Kata sandi database salah.";
  if (/tenant.*not found/i.test(reason)) return "Proyek Supabase tidak ditemukan. Salin ulang alamatnya, dan pastikan proyek tidak sedang dijeda.";
  if (/timeout|ECONNREFUSED|ENOTFOUND|terminated|proxy request failed|network/i.test(reason)) return "Supabase tidak menjawab. Periksa alamatnya, dan pastikan proyek tidak sedang dijeda.";
  return `Belum berhasil. Jawaban dari database: ${reason.slice(0, 200)}`;
}

export async function connectSupabase(user: CurrentUser, url: string, useRemote: boolean): Promise<ConnectResult> {
  assertDeveloper(user);
  const d1 = requireD1();
  const { mode } = await readState(d1);
  const result = mode === "d1" ? await connectPrimary(d1, url, useRemote) : await changePrimaryUrl(d1, url);
  return result.status === "gagal" ? { ...result, reason: explain(result.reason) } : result;
}

export async function copyNow(user: CurrentUser): Promise<string> {
  assertDeveloper(user);
  const d1 = requireD1();
  if ((await readState(d1)).mode !== "supabase") throw new AccessError(409, "Web sedang memakai D1, jadi tidak ada yang perlu disalin.");
  try {
    const count = await pushChanges(d1);
    return count > 0 ? `${count} perubahan disalin ke D1.` : "D1 sudah sama dengan Supabase.";
  } catch (error) {
    throw new AccessError(409, explain(describeError(error)));
  }
}

export async function useBackup(user: CurrentUser): Promise<string> {
  assertDeveloper(user);
  const d1 = requireD1();
  // Perubahan terakhir dikirim dulu. Bila Supabase sedang mati, perpindahan tetap dilakukan.
  await pushChanges(d1).catch(() => 0);
  if (!(await switchToBackup(d1, "Dipindahkan dari halaman Developer.", true))) throw new AccessError(409, "Web sudah memakai D1.");
  return "Web sekarang memakai D1. Web tidak akan kembali sendiri sampai Anda menekan Kembali ke Supabase.";
}

export async function usePrimary(user: CurrentUser): Promise<string> {
  assertDeveloper(user);
  const d1 = requireD1();
  const state = await readState(d1);
  if (state.mode !== "cadangan") throw new AccessError(409, "Web tidak sedang memakai cadangan.");
  try {
    const { rows, conflicts } = await restoreToPrimary(d1, openUrl(state));
    return `Web kembali memakai Supabase. ${rows} baris digabung, ${conflicts} bentrok dicatat.`;
  } catch (error) {
    throw new AccessError(409, explain(describeError(error)));
  }
}
