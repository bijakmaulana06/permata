import type { D1Database } from "@cloudflare/workers-types";
import type { ClientBase } from "pg";
import { acquireLock, guard, isGuardFailure, type D1Mode } from "./d1";
import { withClient } from "./primary";
import { findPg, keyOf, keyText, readD1, readPg, writeD1, writePg, type Changes, type Key, type Row } from "./rows";
import { TABLES } from "./schema";
import { addEvent, openUrl, readState, sealUrl } from "./state";

const PG_LOCK = 727099;
type KeySet = Map<string, Map<string, Key>>;

function addKey(set: KeySet, table: string, pk: string) {
  const key = JSON.parse(pk) as Key;
  const keys = set.get(table) ?? new Map<string, Key>();
  keys.set(keyText(key), key);
  set.set(table, keys);
}

/** Isi terbaru setiap baris yang berubah: ada berarti disalin, tidak ada berarti dihapus. */
async function collect(changed: KeySet, read: (table: string, keys: Key[]) => Promise<Row[]>): Promise<Changes[]> {
  const changes: Changes[] = [];
  for (const [table, keys] of changed) {
    if (!TABLES[table]) continue;
    const upserts = await read(table, [...keys.values()]);
    const found = new Set(upserts.map((row) => keyText(keyOf(table, row))));
    changes.push({ table, upserts, deletes: [...keys].filter(([text]) => !found.has(text)).map(([, key]) => key) });
  }
  return changes;
}

/**
 * Mengirim perubahan Supabase ke D1. Yang disalin adalah isi baris saat ini, bukan
 * urutan kejadiannya, sehingga mengulang penyalinan yang terputus selalu aman.
 */
export async function copyToD1(d1: D1Database, pg: ClientBase): Promise<number> {
  await pg.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  try {
    const lock = await pg.query<{ ok: boolean }>("SELECT pg_try_advisory_xact_lock($1) ok", [PG_LOCK]);
    const { rows } = lock.rows[0].ok
      ? await pg.query<{ seq: string; tbl: string; pk: string }>(`SELECT "seq", "tbl", "pk" FROM "_Change" ORDER BY "seq"`)
      : { rows: [] };
    if (rows.length > 0) {
      const changed: KeySet = new Map();
      for (const { tbl, pk } of rows) addKey(changed, tbl, pk);
      const changes = await collect(changed, (table, keys) => readPg(pg, table, keys));
      await d1.batch([
        guard(d1, `"mode" = 'supabase'`),
        d1.prepare("PRAGMA defer_foreign_keys = on"),
        d1.prepare(`UPDATE "_State" SET "capture" = 0`),
        ...writeD1(d1, changes),
        d1.prepare(`UPDATE "_State" SET "capture" = 1, "lastCopyAt" = ?1`).bind(Date.now()),
      ]);
      await pg.query(`DELETE FROM "_Change" WHERE "seq" = ANY($1::bigint[])`, [rows.map((row) => row.seq)]);
    }
    await pg.query("COMMIT");
    return rows.length;
  } catch (error) {
    await pg.query("ROLLBACK").catch(() => {});
    // Web sudah berpindah ke D1, atau penyalin lain mendahului. Perubahan tetap tercatat.
    if (isGuardFailure(error) || (error as { code?: string }).code === "40001") return 0;
    throw error;
  }
}

interface Merge {
  pg: ClientBase;
  d1: D1Database;
  /** Baris yang ditulis ke Supabase, dari D1. */
  upserts: Map<string, Map<string, Row>>;
  deletes: KeySet;
  conflicts: { table: string; pk: string; kept: Row | null; lost: Row }[];
}

const has = (merge: Merge, table: string, pk: string) => Boolean(merge.upserts.get(table)?.has(pk) || merge.deletes.get(table)?.has(pk));
function put(merge: Merge, table: string, row: Row) {
  const rows = merge.upserts.get(table) ?? new Map<string, Row>();
  rows.set(keyText(keyOf(table, row)), row);
  merge.upserts.set(table, rows);
}
function noteLoss(merge: Merge, table: string, lost: Row, kept: Row | null) {
  const pk = keyText(keyOf(table, lost));
  if (JSON.stringify(lost) === JSON.stringify(kept) || merge.conflicts.some((c) => c.table === table && c.pk === pk)) return;
  merge.conflicts.push({ table, pk, kept, lost });
}

/** Mencatat baris Supabase yang ikut terhapus bersama induknya, sebelum dihapus. */
async function noteDescendants(merge: Merge, table: string, parents: Row[]): Promise<void> {
  if (parents.length === 0) return;
  for (const [child, info] of Object.entries(TABLES)) {
    for (const link of info.parents.filter((parent) => parent.table === table && parent.onDelete === "cascade")) {
      const rows = await findPg(merge.pg, child, link.columns, parents.map((row) => link.refs.map((ref) => row[ref])));
      const fresh = rows.filter((row) => !has(merge, child, keyText(keyOf(child, row))));
      for (const row of fresh) noteLoss(merge, child, row, null);
      await noteDescendants(merge, child, fresh);
    }
  }
}

/** Baris Supabase berkunci lain yang memakai nilai unik milik baris D1. Baris D1 dipertahankan. */
async function settleUniques(merge: Merge): Promise<boolean> {
  let isChanged = false;
  for (const [table, rows] of [...merge.upserts]) {
    for (const { columns, where } of TABLES[table].uniques) {
      // Satu-satunya indeks unik bersyarat hanya berlaku untuk keanggotaan yang masih aktif.
      const active = [...rows.values()].filter((row) => columns.every((name) => row[name] !== null) && (!where || row.leftAt === null));
      const twins = await findPg(merge.pg, table, columns, active.map((row) => columns.map((name) => row[name])));
      for (const twin of twins) {
        const pk = keyText(keyOf(table, twin));
        if (has(merge, table, pk) || (where && twin.leftAt !== null)) continue;
        const [own] = await readD1(merge.d1, table, [keyOf(table, twin)]);
        noteLoss(merge, table, twin, own ?? null);
        if (own) put(merge, table, own);
        else {
          addKey(merge.deletes, table, pk);
          await noteDescendants(merge, table, [twin]);
        }
        isChanged = true;
      }
    }
  }
  return isChanged;
}

/** Induk yang sudah dihapus di Supabase dipulihkan bila D1 masih menulis anaknya. */
async function settleParents(merge: Merge): Promise<boolean> {
  let isChanged = false;
  for (const [table, rows] of [...merge.upserts]) {
    for (const { columns, table: parent } of TABLES[table].parents) {
      const needed = new Map<string, Key>();
      for (const row of rows.values()) {
        const key = columns.map((name) => row[name]) as Key;
        if (key.every((value) => value !== null) && !merge.upserts.get(parent)?.has(keyText(key))) needed.set(keyText(key), key);
      }
      const found = new Set((await readPg(merge.pg, parent, [...needed.values()])).map((row) => keyText(keyOf(parent, row))));
      const missing = [...needed].filter(([pk]) => !found.has(pk)).map(([, key]) => key);
      if (missing.length === 0) continue;
      for (const row of await readD1(merge.d1, parent, missing)) put(merge, parent, row);
      isChanged = true;
    }
  }
  return isChanged;
}

export interface RestoreResult {
  rows: number;
  conflicts: number;
}

/**
 * Mengembalikan data D1 ke Supabase, lalu menjadikan Supabase database utama lagi.
 * Bila satu baris berubah di kedua tempat, isi D1 dipakai karena lebih baru, dan isi
 * Supabase disimpan di `_Conflict`. `isFirst` mengirim seluruh isi D1 ke Supabase yang kosong.
 */
export async function restoreToPrimary(d1: D1Database, url: string, options: { isFirst?: boolean; from?: D1Mode } = {}): Promise<RestoreResult> {
  const mode = options.from ?? (options.isFirst ? "d1" : "cadangan");
  const holder = `pulih-${crypto.randomUUID()}`;
  return withClient(url, async (pg) => {
    // Penulis lain menunggu. Kunci lepas sendiri bila proses ini mati.
    await acquireLock(d1, holder, mode, 120_000);
    const release = () => d1.prepare(`UPDATE "_State" SET "lockHolder" = NULL, "lockUntil" = 0 WHERE "lockHolder" = ?1`).bind(holder).run();
    try {
      await pg.query("BEGIN");
      await pg.query("SELECT pg_advisory_xact_lock($1)", [PG_LOCK]);
      await pg.query("SELECT set_config('permata.salin', 'mati', true)");
      await pg.query("SET CONSTRAINTS ALL DEFERRED");

      const changed: KeySet = new Map();
      if (options.isFirst) {
        for (const table of Object.keys(TABLES)) for (const row of await readD1(d1, table)) addKey(changed, table, keyText(keyOf(table, row)));
      } else {
        const { results } = await d1.prepare(`SELECT DISTINCT "tbl", "pk" FROM "_Change"`).all<{ tbl: string; pk: string }>();
        for (const { tbl, pk } of results) addKey(changed, tbl, pk);
      }
      const merge: Merge = { pg, d1, upserts: new Map(), deletes: new Map(), conflicts: [] };
      for (const { table, upserts, deletes } of await collect(changed, (table, keys) => readD1(d1, table, keys))) {
        for (const row of upserts) put(merge, table, row);
        for (const key of deletes) addKey(merge.deletes, table, keyText(key));
      }

      // Perubahan Supabase yang belum sempat disalin ke D1 sebelum terputus.
      const tail = await pg.query<{ tbl: string; pk: string }>(`SELECT DISTINCT "tbl", "pk" FROM "_Change"`);
      const both: KeySet = new Map();
      for (const { tbl, pk } of tail.rows) if (has(merge, tbl, keyText(JSON.parse(pk) as Key))) addKey(both, tbl, pk);
      for (const [table, keys] of both) {
        for (const row of await readPg(pg, table, [...keys.values()])) noteLoss(merge, table, row, merge.upserts.get(table)?.get(keyText(keyOf(table, row))) ?? null);
      }
      for (const [table, keys] of [...merge.deletes]) await noteDescendants(merge, table, await readPg(pg, table, [...keys.values()]));
      for (let round = 0; round < 20; round += 1) {
        const uniques = await settleUniques(merge);
        const parents = await settleParents(merge);
        if (!uniques && !parents) break;
      }

      const tables = new Set([...merge.upserts.keys(), ...merge.deletes.keys()]);
      const changes = [...tables].map((table) => ({
        table,
        upserts: [...(merge.upserts.get(table)?.values() ?? [])],
        deletes: [...(merge.deletes.get(table)?.values() ?? [])],
      }));
      await writePg(pg, changes);
      // Dicatat sebelum disahkan: lebih baik tercatat dua kali daripada hilang.
      const at = Date.now();
      if (merge.conflicts.length > 0) {
        await d1.batch(
          merge.conflicts.map(({ table, pk, kept, lost }) =>
            d1
              .prepare(`INSERT INTO "_Conflict" ("at", "tbl", "pk", "kept", "lost") VALUES (?1, ?2, ?3, ?4, ?5)`)
              .bind(at, table, pk, kept && JSON.stringify(kept), JSON.stringify(lost)),
          ),
        );
      }
      await pg.query("COMMIT");

      const rows = changes.reduce((sum, change) => sum + change.upserts.length + change.deletes.length, 0);
      await d1.batch([
        guard(d1, `"lockHolder" = ?1 AND "mode" = ?2`, holder, mode),
        d1.prepare(`DELETE FROM "_Change"`),
        d1
          .prepare(
            `UPDATE "_State" SET "mode" = 'supabase', "since" = ?1, "healthy" = 0, "manual" = 0, "lastError" = NULL, "lastCheckAt" = ?1, "lastCopyAt" = ?1, "lockHolder" = NULL, "lockUntil" = 0, "primaryUrl" = ?2`,
          )
          .bind(at, sealUrl(url)),
        addEvent(
          d1,
          options.isFirst
            ? `Supabase disambungkan. ${rows} baris disalin.`
            : `Kembali ke Supabase. ${rows} baris digabung, ${merge.conflicts.length} bentrok dicatat.`,
        ),
      ]);
      await copyToD1(d1, pg);
      return { rows, conflicts: merge.conflicts.length };
    } catch (error) {
      await pg.query("ROLLBACK").catch(() => {});
      await release();
      throw error;
    }
  });
}

/** Mengganti seluruh isi D1 dengan isi Supabase. */
export async function replaceD1(d1: D1Database, pg: ClientBase): Promise<number> {
  await pg.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  try {
    await pg.query("SELECT pg_advisory_xact_lock($1)", [PG_LOCK]);
    const { rows: seen } = await pg.query<{ seq: string }>(`SELECT "seq" FROM "_Change"`);
    const changes: Changes[] = [];
    for (const table of Object.keys(TABLES)) changes.push({ table, upserts: await readPg(pg, table), deletes: [] });
    await d1.batch([
      guard(d1, `"lockHolder" IS NULL AND "mode" IN ('d1', 'supabase')`),
      d1.prepare("PRAGMA defer_foreign_keys = on"),
      d1.prepare(`UPDATE "_State" SET "capture" = 0`),
      ...Object.keys(TABLES).toReversed().map((table) => d1.prepare(`DELETE FROM "${table}"`)),
      ...writeD1(d1, changes),
      d1.prepare(`UPDATE "_State" SET "capture" = 1, "mode" = 'supabase', "since" = ?1, "lastCopyAt" = ?1`).bind(Date.now()),
    ]);
    await pg.query(`DELETE FROM "_Change" WHERE "seq" = ANY($1::bigint[])`, [seen.map((row) => row.seq)]);
    await pg.query("COMMIT");
    return changes.reduce((sum, change) => sum + change.upserts.length, 0);
  } catch (error) {
    await pg.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

/** Salinan setelah sebuah permintaan menulis, dan secara berkala lewat jadwal. */
export async function pushChanges(d1: D1Database): Promise<number> {
  const state = await readState(d1);
  if (state.mode !== "supabase") return 0;
  return withClient(openUrl(state), (pg) => copyToD1(d1, pg));
}
