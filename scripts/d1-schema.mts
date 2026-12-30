import "dotenv/config";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { Client } from "pg";

/**
 * Membuat skema D1 dan daftar kolom dari katalog PostgreSQL yang sudah dimigrasi.
 * Jalankan ulang setiap kali skema Prisma berubah: `npm run d1:skema`.
 */
const db = new Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const rows = async <T,>(sql: string) => (await db.query(sql)).rows as T[];

const NOT_OURS = `n.nspname = 'public' AND c.relkind = 'r' AND c.relname NOT LIKE '\\_%migrations' AND c.relname NOT IN ('_Change')`;
const columns = await rows<{ t: string; c: string; type: string; mod: number; notnull: boolean; def: string | null; kind: string }>(`
  SELECT c.relname t, a.attname c, format_type(a.atttypid, NULL) type, a.atttypmod mod, a.attnotnull "notnull",
         pg_get_expr(d.adbin, d.adrelid) def, y.typtype kind
  FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace
  JOIN pg_type y ON y.oid = a.atttypid LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
  WHERE ${NOT_OURS} AND a.attnum > 0 AND NOT a.attisdropped ORDER BY c.relname, a.attnum`);
const constraints = await rows<{ t: string; name: string; kind: string; def: string; cols: string[]; ref: string | null; refcols: string[] | null; ondelete: string }>(`
  SELECT c.relname t, k.conname name, k.contype kind, pg_get_constraintdef(k.oid) def, r.relname ref, k.confdeltype ondelete,
    ARRAY(SELECT a.attname::text FROM unnest(k.conkey) WITH ORDINALITY u(n, o) JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = u.n ORDER BY u.o) cols,
    ARRAY(SELECT a.attname::text FROM unnest(k.confkey) WITH ORDINALITY u(n, o) JOIN pg_attribute a ON a.attrelid = k.confrelid AND a.attnum = u.n ORDER BY u.o) refcols
  FROM pg_constraint k JOIN pg_class c ON c.oid = k.conrelid JOIN pg_namespace n ON n.oid = c.relnamespace LEFT JOIN pg_class r ON r.oid = k.confrelid
  WHERE ${NOT_OURS} ORDER BY c.relname, k.conname`);
const indexes = await rows<{ t: string; def: string; uniq: boolean; cols: string[] }>(`
  SELECT c.relname t, pg_get_indexdef(i.indexrelid) def, i.indisunique uniq,
    ARRAY(SELECT a.attname::text FROM unnest(i.indkey::int[]) WITH ORDINALITY u(n, o) JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = u.n ORDER BY u.o) cols
  FROM pg_index i JOIN pg_class c ON c.oid = i.indrelid JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE ${NOT_OURS} AND NOT i.indisprimary ORDER BY c.relname, i.indexrelid::regclass::text`);
const version = (await rows<{ m: string }>(`SELECT max(migration_name) m FROM _prisma_migrations`))[0].m;
await db.end();

type Kind = "text" | "enum" | "int" | "float" | "bool" | "date" | "list" | "ints" | `num${number}`;
const kindOf = (c: (typeof columns)[number]): Kind => {
  if (c.type === "integer[]") return "ints";
  if (c.type.endsWith("[]")) return "list";
  if (c.kind === "e") return "enum";
  if (c.type === "text") return "text";
  if (c.type === "integer") return "int";
  if (c.type === "double precision") return "float";
  if (c.type === "boolean") return "bool";
  if (c.type.startsWith("timestamp")) return "date";
  if (c.type === "numeric") return `num${(c.mod - 4) & 0xffff}`;
  throw new Error(`Tipe ${c.type} pada ${c.t}.${c.c} belum dikenal D1.`);
};
const sqliteType = (k: Kind) => (k === "int" || k === "bool" ? "INTEGER" : k === "float" || k.startsWith("num") ? "REAL" : "TEXT");
const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
const toSqlite = (sql: string) =>
  sql
    .replace(/::(?:"[^"]+"|[a-z ]+)(\[\])?/g, "")
    .replace(/num_nonnulls\(([^)]+)\)/g, (_, list: string) => `(${list.split(",").map((x) => `(${x.trim()} IS NOT NULL)`).join(" + ")})`);
const defaultOf = (def: string) => {
  if (/CURRENT_TIMESTAMP|now\(\)/.test(def)) return NOW;
  if (/ARRAY\[\]|'\{\}'/.test(def)) return `'[]'`;
  return toSqlite(def);
};
const q = (name: string) => `"${name}"`;
const list = (names: string[]) => names.map(q).join(", ");

const names = [...new Set(columns.map((c) => c.t))];
const fks = (t: string) => constraints.filter((k) => k.t === t && k.kind === "f");
// Induk lebih dulu, supaya data dapat disisipkan berurutan.
const ordered: string[] = [];
const visit = (t: string, trail: string[]) => {
  if (ordered.includes(t) || trail.includes(t)) return;
  for (const k of fks(t)) if (k.ref !== t) visit(k.ref!, [...trail, t]);
  ordered.push(t);
};
names.forEach((t) => visit(t, []));

const out: string[] = [`-- Dibuat oleh scripts/d1-schema.mts dari migrasi ${version}. Jangan disunting langsung.`];
const meta: Record<string, unknown> = {};
for (const t of ordered) {
  const cols = columns.filter((c) => c.t === t);
  const pk = constraints.find((k) => k.t === t && k.kind === "p")!.cols;
  const lines = cols.map((c) => `  ${q(c.c)} ${sqliteType(kindOf(c))}${c.notnull ? " NOT NULL" : ""}${c.def ? ` DEFAULT ${defaultOf(c.def)}` : ""}`);
  lines.push(`  PRIMARY KEY (${list(pk)})`);
  for (const k of constraints.filter((k) => k.t === t && k.kind === "c")) lines.push(`  CONSTRAINT ${q(k.name)} ${toSqlite(k.def)}`);
  for (const k of fks(t)) lines.push(`  CONSTRAINT ${q(k.name)} ${k.def.replace(/ NOT VALID| DEFERRABLE.*$/g, "")}`);
  out.push(`CREATE TABLE ${q(t)} (\n${lines.join(",\n")}\n);`);
  for (const i of indexes.filter((i) => i.t === t)) out.push(`${toSqlite(i.def).replace("public.", "").replace(" USING btree", "")};`);

  const pkJson = (row: string) => `json_array(${pk.map((c) => `${row}.${q(c)}`).join(", ")})`;
  const old = `json_object(${cols.map((c) => `'${c.c}', OLD.${q(c.c)}`).join(", ")})`;
  const log = (op: string, row: string, value: string) =>
    `INSERT INTO "_Change" ("tx", "tbl", "pk", "op", "old") SELECT coalesce("lockHolder", ''), '${t}', ${pkJson(row)}, '${op}', ${value} FROM "_State"`;
  const when = `WHEN (SELECT "capture" FROM "_State") = 1`;
  out.push(
    `CREATE TRIGGER "${t}_catat_i" AFTER INSERT ON ${q(t)} ${when} BEGIN ${log("I", "NEW", "NULL")}; END;`,
    `CREATE TRIGGER "${t}_catat_u" AFTER UPDATE ON ${q(t)} ${when} BEGIN SELECT RAISE(ABORT, 'Kunci utama tidak boleh berubah') WHERE ${pkJson("OLD")} <> ${pkJson("NEW")}; ${log("U", "NEW", old)}; END;`,
    `CREATE TRIGGER "${t}_catat_d" AFTER DELETE ON ${q(t)} ${when} BEGIN ${log("D", "OLD", old)}; END;`,
  );
  // Kolom yang aman diberi nilai sementara, agar dua baris dapat bertukar nilai unik.
  const checks = constraints.filter((k) => k.t === t && k.kind === "c").flatMap((k) => k.cols);
  const park = indexes
    .filter((i) => i.t === t && i.uniq)
    .map((i) => {
      const free = i.cols.filter((name) => !pk.includes(name) && !checks.includes(name));
      const kind = (name: string) => kindOf(cols.find((c) => c.c === name)!);
      const column = free.find((name) => kind(name) === "text") ?? free.find((name) => kind(name) === "int");
      if (!column) throw new Error(`Indeks unik ${i.def} tidak punya kolom yang aman.`);
      return column;
    });
  meta[t] = {
    park: [...new Set(park)],
    columns: Object.fromEntries(cols.map((c) => [c.c, kindOf(c)])),
    pk,
    uniques: indexes.filter((i) => i.t === t && i.uniq).map((i) => ({ columns: i.cols, where: i.def.match(/ WHERE (.+)$/)?.[1] ?? null })),
    parents: fks(t).map((k) => ({ columns: k.cols, table: k.ref, refs: k.refcols, onDelete: k.ondelete === "c" ? "cascade" : k.ondelete === "n" ? "null" : "restrict" })),
  };
}

const infra = `
CREATE TABLE "_State" (
  "id" INTEGER PRIMARY KEY CHECK ("id" = 1),
  "mode" TEXT NOT NULL DEFAULT 'd1' CHECK ("mode" IN ('d1', 'supabase', 'cadangan')),
  "schema" TEXT NOT NULL,
  "capture" INTEGER NOT NULL DEFAULT 1,
  "lockHolder" TEXT,
  "lockUntil" INTEGER NOT NULL DEFAULT 0,
  "primaryUrl" TEXT,
  "since" INTEGER NOT NULL DEFAULT 0,
  "healthy" INTEGER NOT NULL DEFAULT 0,
  "manual" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "lastCheckAt" INTEGER,
  "lastCopyAt" INTEGER,
  "lastCronAt" INTEGER,
  "webUrl" TEXT
);
INSERT INTO "_State" ("id", "schema") VALUES (1, '${version}');
CREATE TABLE "_Change" ("seq" INTEGER PRIMARY KEY AUTOINCREMENT, "tx" TEXT NOT NULL, "tbl" TEXT NOT NULL, "pk" TEXT NOT NULL, "op" TEXT NOT NULL, "old" TEXT);
CREATE INDEX "_Change_tx" ON "_Change" ("tx");
CREATE TABLE "_Conflict" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "at" INTEGER NOT NULL, "tbl" TEXT NOT NULL, "pk" TEXT NOT NULL, "kept" TEXT, "lost" TEXT);
CREATE TABLE "_Event" ("id" INTEGER PRIMARY KEY AUTOINCREMENT, "at" INTEGER NOT NULL, "text" TEXT NOT NULL);
CREATE TABLE "_Limit" ("key" TEXT PRIMARY KEY, "count" INTEGER NOT NULL, "resetAt" INTEGER NOT NULL);
CREATE TABLE "_Guard" ("id" INTEGER PRIMARY KEY, "ok" INTEGER NOT NULL);`;
out.splice(1, 0, infra);

// Nama kolom yang sama harus bertipe sama, karena hasil kueri dibaca berdasarkan nama.
const byName = new Map<string, Set<string>>();
for (const c of columns) byName.set(c.c, (byName.get(c.c) ?? new Set()).add(kindOf(c)));
const clash = [...byName].filter(([, kinds]) => kinds.size > 1).map(([name, kinds]) => `${name}: ${[...kinds].join("/")}`);

await mkdir("d1", { recursive: true });
await writeFile("d1/0001_skema.sql", out.join("\n") + "\n");
await writeFile(
  "src/server/edge/schema.ts",
  `// Dibuat oleh scripts/d1-schema.mts. Jangan disunting langsung.
export type ColumnKind = "text" | "enum" | "int" | "float" | "bool" | "date" | "list" | "ints" | \`num\${number}\`;
export interface TableInfo {
  columns: Record<string, ColumnKind>;
  pk: string[];
  /** Kolom yang aman diberi nilai sementara saat nilai unik bertukar. */
  park: string[];
  uniques: { columns: string[]; where: string | null }[];
  parents: { columns: string[]; table: string; refs: string[]; onDelete: string }[];
}
export const SCHEMA_VERSION = ${JSON.stringify(version)};
/** Urut dari induk ke anak. */
export const TABLES: Record<string, TableInfo> = ${JSON.stringify(meta, null, 1)};
`,
);
// Migrasi yang sama dibawa di dalam kode, karena Workers tidak dapat menjalankan Prisma CLI.
const folders = (await readdir("prisma/migrations", { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
const migrations = await Promise.all(
  folders.map(async (name) => {
    const sql = await readFile(`prisma/migrations/${name}/migration.sql`);
    return { name, checksum: createHash("sha256").update(sql).digest("hex"), sql: sql.toString("utf8") };
  }),
);
await writeFile(
  "src/server/edge/migrations.ts",
  `// Dibuat oleh scripts/d1-schema.mts. Jangan disunting langsung.\nexport const MIGRATIONS = ${JSON.stringify(migrations, null, 1)};\n`,
);
console.log(`${ordered.length} tabel. Tipe berbeda pada nama sama: ${clash.join(", ") || "tidak ada"}`);
