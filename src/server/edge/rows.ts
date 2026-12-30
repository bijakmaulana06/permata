import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import type { ClientBase } from "pg";
import { fromSqlite } from "./dialect";
import { TABLES, type ColumnKind, type TableInfo } from "./schema";

/** Nilai netral di antara dua database: tanggal ISO, boolean asli, daftar sebagai array. */
export type Row = Record<string, unknown>;
export type Key = (string | number)[];
/** Isi `pk` sebagai teks, sama di `_Change` kedua database. */
export const keyText = (key: Key) => JSON.stringify(key);
export const keyOf = (table: string, row: Row): Key => TABLES[table].pk.map((name) => row[name] as string | number);

const names = (info: TableInfo) => Object.keys(info.columns);
const list = (columns: string[]) => columns.map((name) => `"${name}"`).join(", ");

function fromPostgres(value: unknown, kind: ColumnKind): unknown {
  if (value === null) return null;
  if (kind === "date") return new Date(`${(value as string).replace(/Z$/, "")}Z`).toISOString();
  if (kind.startsWith("num")) return Number(value).toFixed(Number(kind.slice(3)));
  return value;
}
function toSqlite(value: unknown, kind: ColumnKind): unknown {
  if (value === null || value === undefined) return null;
  if (kind === "bool") return value ? 1 : 0;
  if (kind === "list" || kind === "ints") return JSON.stringify(value);
  if (kind.startsWith("num")) return Number(value);
  return value;
}

/** Memotong menurut ukuran, karena D1 membatasi satu nilai 2 MB. */
function chunk<T>(items: T[], maxBytes = 900_000): string[] {
  const chunks: string[] = [];
  let current: string[] = [];
  let size = 0;
  for (const item of items) {
    const text = JSON.stringify(item);
    // Satu huruf dapat memakai sampai tiga byte.
    if (size + text.length * 3 > maxBytes && current.length > 0) {
      chunks.push(`[${current.join(",")}]`);
      current = [];
      size = 0;
    }
    current.push(text);
    size += text.length * 3 + 1;
  }
  if (current.length > 0) chunks.push(`[${current.join(",")}]`);
  return chunks;
}

/* ───────────── PostgreSQL ───────────── */

const PG_TYPE = (kind: ColumnKind) => (kind === "int" ? "int" : "text");
const pgKeys = (info: TableInfo, param = "$1") =>
  `SELECT ${info.pk.map((name, i) => `(k->>${i})::${PG_TYPE(info.columns[name])}`).join(", ")} FROM jsonb_array_elements(${param}::jsonb) k`;
const pgPk = (info: TableInfo) => info.pk.map((name) => `"${name}"${info.columns[name] === "int" ? "" : "::text"}`).join(", ");

export async function readPg(pg: ClientBase, table: string, keys?: Key[]): Promise<Row[]> {
  if (keys?.length === 0) return [];
  const info = TABLES[table];
  const where = keys ? ` WHERE (${pgPk(info)}) IN (${pgKeys(info)})` : "";
  const { rows } = await pg.query<{ r: Row }>(`SELECT to_jsonb(t) r FROM "${table}" t${where}`, keys ? [JSON.stringify(keys)] : []);
  return rows.map(({ r }) => Object.fromEntries(names(info).map((name) => [name, fromPostgres(r[name] ?? null, info.columns[name])])));
}

/** Mencari baris yang kolomnya bernilai sama, misalnya anak dari sebuah induk. */
export async function findPg(pg: ClientBase, table: string, columns: string[], values: unknown[][]): Promise<Row[]> {
  if (values.length === 0) return [];
  const info = TABLES[table];
  const match = columns.map((name, i) => `t."${name}"::text = k->>${i}`).join(" AND ");
  const { rows } = await pg.query<{ r: Row }>(
    `SELECT DISTINCT to_jsonb(t) r FROM "${table}" t JOIN jsonb_array_elements($1::jsonb) k ON ${match}`,
    [JSON.stringify(values)],
  );
  return rows.map(({ r }) => Object.fromEntries(names(info).map((name) => [name, fromPostgres(r[name] ?? null, info.columns[name])])));
}

export interface Changes {
  table: string;
  upserts: Row[];
  deletes: Key[];
}

const inOrder = (changes: Changes[]) => {
  const byName = new Map(changes.map((change) => [change.table, change]));
  return Object.keys(TABLES).flatMap((table) => byName.get(table) ?? []);
};

/** Dijalankan di dalam transaksi pemanggil. Kunci asing harus sudah ditunda. */
export async function writePg(pg: ClientBase, changes: Changes[]) {
  const ordered = inOrder(changes);
  for (const { table, upserts, deletes } of ordered) {
    const info = TABLES[table];
    const touched = [...upserts.map((row) => keyOf(table, row)), ...deletes];
    for (const column of info.park) {
      const kind = info.columns[column];
      const value = kind === "int" ? `-1000000 - n` : `'parkir:' || n || ':' || gen_random_uuid()`;
      for (const part of chunk(touched)) {
        await pg.query(
          `UPDATE "${table}" t SET "${column}" = ${value} FROM (SELECT ${info.pk.map((name) => `"${name}" AS "k_${name}"`).join(", ")}, row_number() OVER () n
             FROM "${table}" WHERE (${pgPk(info)}) IN (${pgKeys(info)})) x WHERE ${info.pk.map((name) => `t."${name}" = x."k_${name}"`).join(" AND ")}`,
          [part],
        );
      }
    }
  }
  for (const { table, upserts } of ordered) {
    const info = TABLES[table];
    const rest = names(info).filter((name) => !info.pk.includes(name));
    for (const part of chunk(upserts)) {
      await pg.query(
        `INSERT INTO "${table}" (${list(names(info))}) SELECT ${list(names(info))} FROM json_populate_recordset(NULL::"${table}", $1::json)
         ON CONFLICT (${list(info.pk)}) ${rest.length > 0 ? `DO UPDATE SET ${rest.map((name) => `"${name}" = EXCLUDED."${name}"`).join(", ")}` : "DO NOTHING"}`,
        [part],
      );
    }
  }
  for (const { table, deletes } of ordered.toReversed()) {
    for (const part of chunk(deletes)) await pg.query(`DELETE FROM "${table}" WHERE (${pgPk(TABLES[table])}) IN (${pgKeys(TABLES[table])})`, [part]);
  }
}

/* ───────────── D1 ───────────── */

const d1Keys = (info: TableInfo) => `SELECT ${info.pk.map((_, i) => `json_extract(value, '$[${i}]')`).join(", ")} FROM json_each(?1)`;
const d1In = (info: TableInfo) => `(${list(info.pk)}) IN (${d1Keys(info)})`;

export async function readD1(d1: D1Database, table: string, keys?: Key[]): Promise<Row[]> {
  const info = TABLES[table];
  const convert = (row: Row) => Object.fromEntries(names(info).map((name) => [name, fromSqlite(row[name], info.columns[name])]));
  if (keys) {
    const parts = await Promise.all(chunk(keys).map((part) => d1.prepare(`SELECT * FROM "${table}" WHERE ${d1In(info)}`).bind(part).all<Row>()));
    return parts.flatMap((part) => part.results.map(convert));
  }
  const rows: Row[] = [];
  const PAGE = 2_000;
  for (let offset = 0; ; offset += PAGE) {
    const { results } = await d1.prepare(`SELECT * FROM "${table}" ORDER BY ${list(info.pk)} LIMIT ${PAGE} OFFSET ${offset}`).all<Row>();
    rows.push(...results.map(convert));
    if (results.length < PAGE) return rows;
  }
}

/** Kueri untuk satu `batch`. Pemanggil mematikan pencatatan dan menunda kunci asing. */
export function writeD1(d1: D1Database, changes: Changes[]): D1PreparedStatement[] {
  const ordered = inOrder(changes);
  const park = ordered.flatMap(({ table, upserts, deletes }) => {
    const info = TABLES[table];
    const touched = [...upserts.map((row) => keyOf(table, row)), ...deletes];
    return info.park.flatMap((column) =>
      chunk(touched).map((part) =>
        d1
          .prepare(`UPDATE "${table}" SET "${column}" = ${info.columns[column] === "int" ? "-1000000 - rowid" : "'parkir:' || rowid"} WHERE ${d1In(info)}`)
          .bind(part),
      ),
    );
  });
  const upsert = ordered.flatMap(({ table, upserts }) => {
    const info = TABLES[table];
    const columns = names(info);
    const rest = columns.filter((name) => !info.pk.includes(name));
    return chunk(upserts.map((row) => columns.map((name) => toSqlite(row[name], info.columns[name])))).map((part) =>
      d1
        .prepare(
          `INSERT INTO "${table}" (${list(columns)}) SELECT ${columns.map((_, i) => `json_extract(value, '$[${i}]')`).join(", ")} FROM json_each(?1) WHERE true
           ON CONFLICT (${list(info.pk)}) ${rest.length > 0 ? `DO UPDATE SET ${rest.map((name) => `"${name}" = excluded."${name}"`).join(", ")}` : "DO NOTHING"}`,
        )
        .bind(part),
    );
  });
  const remove = ordered
    .toReversed()
    .flatMap(({ table, deletes }) => chunk(deletes).map((part) => d1.prepare(`DELETE FROM "${table}" WHERE ${d1In(TABLES[table])}`).bind(part)));
  return [...park, ...upsert, ...remove];
}
