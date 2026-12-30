import { ColumnTypeEnum, type ArgType, type ColumnType, type SqlQuery, type SqlResultSet } from "@prisma/driver-adapter-utils";
import { TABLES, type ColumnKind } from "./schema";

/**
 * Menerjemahkan SQL PostgreSQL buatan Prisma ke SQLite milik D1, sehingga seluruh
 * aplikasi memakai satu klien Prisma untuk kedua database.
 */
export interface Translated {
  sql: string;
  params: (string | number | null)[];
  /** `lock` adalah kueri yang hanya bertujuan mengunci baris di PostgreSQL. */
  kind: "read" | "write" | "lock";
}

/** D1 menerima paling banyak 100 parameter per kueri. */
const MAX_PARAMS = 100;

function toParam(value: unknown, type?: ArgType): string | number | null {
  if (value === null || value === undefined) return null;
  if (Array.isArray(value)) return JSON.stringify(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "bigint") return Number(value);
  if (type?.scalarType === "datetime") return new Date(value as string).toISOString();
  if (type?.scalarType === "decimal") return Number(value);
  if (typeof value === "number" || typeof value === "string") return value;
  return JSON.stringify(value);
}

export function translate({ sql, args, argTypes }: SqlQuery): Translated {
  const params = args.map((arg, i) => toParam(arg, argTypes[i]));
  if (/\bFOR UPDATE\b|\bpg_advisory_xact_lock\b/.test(sql)) return { sql: "", params: [], kind: "lock" };

  let text = sql
    .replace(/CAST\((\$\d+)::text AS "public"\."\w+"\)/g, "$1")
    .replaceAll('"public".', "")
    .replace(/("\w+")::text(?!\[)/g, "$1")
    .replace(/(LIMIT \$\d+ )?OFFSET (\$\d+)/g, (_, limit: string | undefined, offset: string) => `${limit ?? "LIMIT -1 "}OFFSET ${offset}`)
    // LIKE di D1 dibatasi 50 byte, jadi pencarian memakai perbandingan biasa.
    .replace(/((?:"\w+"\.)?"\w+") (NOT )?ILIKE \('%' \|\| (\$\d+) \|\| '%'\)/g, (_, column: string, not: string | undefined, value: string) =>
      `instr(lower(${column}), lower(${value})) ${not ? "= 0" : "> 0"}`,
    )
    .replace(/((?:"\w+"\.)?"\w+") ILIKE (\$\d+)/g, "lower($1) = lower($2)");
  if (/::|\bI?LIKE\b|\bLATERAL\b|\bANY\s*\(|\bARRAY\b/.test(text)) throw new Error(`SQL belum didukung di D1: ${text.slice(0, 200)}`);

  const kind = /^\s*(INSERT|UPDATE|DELETE)\b/i.test(text) ? "write" : "read";
  if (kind === "write" && !/\bRETURNING\b/.test(text)) text += " RETURNING 1";
  if (params.length > MAX_PARAMS) {
    // Banyak JSON kecil, bukan satu yang besar: SQLite mengurai JSON-nya untuk setiap nilai.
    const size = Math.ceil(params.length / MAX_PARAMS);
    const packed = Array.from({ length: Math.ceil(params.length / size) }, (_, i) => JSON.stringify(params.slice(i * size, (i + 1) * size)));
    const place = (n: number) => `json_extract(?${Math.floor((n - 1) / size) + 1},'$[${(n - 1) % size}]')`;
    return { sql: text.replace(/\$(\d+)/g, (_, n: string) => place(Number(n))), params: packed, kind };
  }
  return { sql: text.replace(/\$(\d+)/g, "?$1"), params, kind };
}

const ANY_TABLE = new Map<string, ColumnKind>();
for (const table of Object.values(TABLES)) for (const [name, kind] of Object.entries(table.columns)) ANY_TABLE.set(name, kind);

const TYPE: Record<string, ColumnType> = {
  text: ColumnTypeEnum.Text,
  enum: ColumnTypeEnum.Text,
  int: ColumnTypeEnum.Int32,
  float: ColumnTypeEnum.Double,
  bool: ColumnTypeEnum.Boolean,
  date: ColumnTypeEnum.DateTime,
  list: ColumnTypeEnum.TextArray,
  ints: ColumnTypeEnum.Int32Array,
};

export function fromSqlite(value: unknown, kind: ColumnKind | undefined): unknown {
  if (value === null || value === undefined || !kind) return value ?? null;
  if (kind === "bool") return Boolean(value);
  if (kind === "list") return JSON.parse(value as string);
  // Prisma mengirim isi daftar angka sebagai teks.
  if (kind === "ints") return (JSON.parse(value as string) as unknown[]).map(Number);
  if (kind.startsWith("num")) return Number(value).toFixed(Number(kind.slice(3)));
  return value;
}

export function toResultSet(sql: string, columnNames: string[], rows: unknown[][]): SqlResultSet {
  const main = sql.match(/\b(?:FROM|INTO|UPDATE) "(\w+)"/)?.[1];
  const own = main ? TABLES[main]?.columns : undefined;
  const kinds = columnNames.map((name) => own?.[name] ?? ANY_TABLE.get(name));
  return {
    columnNames,
    columnTypes: kinds.map((kind, i) => {
      if (kind) return TYPE[kind] ?? ColumnTypeEnum.Numeric;
      return rows.some((row) => typeof row[i] === "string") ? ColumnTypeEnum.Text : ColumnTypeEnum.UnknownNumber;
    }),
    rows: rows.map((row) => row.map((value, i) => fromSqlite(value, kinds[i]))),
  };
}
