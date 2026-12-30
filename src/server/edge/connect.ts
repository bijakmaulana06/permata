import type { D1Database } from "@cloudflare/workers-types";
import type { ClientBase } from "pg";
import { MIGRATIONS } from "./migrations";
import { describeError, withClient } from "./primary";
import { TABLES } from "./schema";
import { addEvent, readState, sealUrl } from "./state";
import { replaceD1, restoreToPrimary } from "./sync";

/** Pencatat perubahan dan pengaman di sisi Supabase. Aman dijalankan berulang kali. */
async function installCapture(pg: ClientBase) {
  await pg.query(`CREATE TABLE IF NOT EXISTS "_Change" ("seq" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, "tbl" text NOT NULL, "pk" text NOT NULL)`);
  await pg.query(`
    CREATE OR REPLACE FUNCTION permata_catat() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
    DECLARE isi jsonb;
    BEGIN
      IF current_setting('permata.salin', true) = 'mati' THEN RETURN NULL; END IF;
      IF TG_OP = 'DELETE' THEN isi := to_jsonb(OLD); ELSE isi := to_jsonb(NEW); END IF;
      INSERT INTO "_Change" ("tbl", "pk")
      VALUES (TG_TABLE_NAME, (SELECT jsonb_agg(isi -> k ORDER BY o) FROM unnest(TG_ARGV) WITH ORDINALITY u(k, o))::text);
      RETURN NULL;
    END $fn$`);
  for (const [table, { pk }] of Object.entries(TABLES)) {
    await pg.query(`CREATE OR REPLACE TRIGGER permata_catat AFTER INSERT OR UPDATE OR DELETE ON "${table}"
      FOR EACH ROW EXECUTE FUNCTION permata_catat(${pk.map((name) => `'${name}'`).join(", ")})`);
  }
  // Tanpa RLS, tabel di skema public dapat dibaca lewat Data API Supabase. Tidak ada
  // policy yang dibuat, jadi hanya koneksi milik aplikasi ini yang dapat membacanya.
  for (const table of [...Object.keys(TABLES), "_Change", "_prisma_migrations"]) {
    await pg.query(`ALTER TABLE "${table}" ENABLE ROW LEVEL SECURITY`);
  }
  const { rows } = await pg.query<{ sql: string }>(
    `SELECT format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY IMMEDIATE', conrelid::regclass, conname) sql
     FROM pg_constraint WHERE contype = 'f' AND NOT condeferrable AND connamespace = 'public'::regnamespace`,
  );
  for (const { sql } of rows) await pg.query(sql);
}

/** Setara `prisma migrate deploy`, dan tercatat di tabel yang sama. */
async function migrate(pg: ClientBase): Promise<number> {
  await pg.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" varchar(36) PRIMARY KEY, "checksum" varchar(64) NOT NULL, "finished_at" timestamptz, "migration_name" varchar(255) NOT NULL,
    "logs" text, "rolled_back_at" timestamptz, "started_at" timestamptz NOT NULL DEFAULT now(), "applied_steps_count" integer NOT NULL DEFAULT 0)`);
  const { rows } = await pg.query<{ migration_name: string }>(`SELECT "migration_name" FROM "_prisma_migrations" WHERE "finished_at" IS NOT NULL`);
  const done = new Set(rows.map((row) => row.migration_name));
  const pending = MIGRATIONS.filter(({ name }) => !done.has(name));
  for (const { name, checksum, sql } of pending) {
    await pg.query(sql);
    await pg.query(
      `INSERT INTO "_prisma_migrations" ("id", "checksum", "finished_at", "migration_name", "applied_steps_count") VALUES (gen_random_uuid(), $1, now(), $2, 1)`,
      [checksum, name],
    );
  }
  return pending.length;
}

export async function preparePrimary(pg: ClientBase): Promise<number> {
  await pg.query("BEGIN");
  try {
    await pg.query("SELECT pg_advisory_xact_lock(727098)");
    const count = await migrate(pg);
    await installCapture(pg);
    await pg.query("COMMIT");
    return count;
  } catch (error) {
    await pg.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

export type PrimaryContent = "kosong" | "permata" | "lain";

/** Isi database yang akan disambungkan. Database berisi tabel lain tidak pernah disentuh. */
export async function inspectPrimary(pg: ClientBase): Promise<PrimaryContent> {
  const { rows } = await pg.query<{ name: string }>(`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public'`);
  const names = new Set(rows.map((row) => row.name));
  if (names.has("_prisma_migrations") && names.has("ServiceSetting")) {
    const { rows: users } = await pg.query(`SELECT 1 FROM "User" LIMIT 1`);
    return users.length > 0 ? "permata" : "kosong";
  }
  return Object.keys(TABLES).some((name) => names.has(name)) ? "lain" : "kosong";
}

export type ConnectResult = { status: "tersambung"; rows: number } | { status: "pilih" } | { status: "gagal"; reason: string };

/**
 * Menyambungkan Supabase dari halaman Developer.
 * Supabase kosong diisi dari D1. Supabase yang sudah berisi data Permata hanya dipakai
 * setelah pengguna memilih `useRemote`, karena isinya menggantikan isi D1.
 */
export async function connectPrimary(d1: D1Database, url: string, useRemote = false): Promise<ConnectResult> {
  try {
    const state = await readState(d1);
    const sealed = sealUrl(url);
    const content = await withClient(url, inspectPrimary);
    if (content === "lain") {
      return { status: "gagal", reason: "Database ini sudah memuat tabel lain yang bernama sama. Gunakan proyek Supabase yang kosong." };
    }
    if (state.mode !== "d1") return { status: "gagal", reason: "Supabase sudah tersambung. Gunakan Ganti alamat." };
    if (content === "permata" && !useRemote) return { status: "pilih" };
    await withClient(url, preparePrimary);
    await d1.prepare(`UPDATE "_State" SET "primaryUrl" = ?1`).bind(sealed).run();
    if (content === "permata") {
      const rows = await withClient(url, (pg) => replaceD1(d1, pg));
      await addEvent(d1, `Supabase disambungkan. ${rows} baris dari Supabase dipakai.`).run();
      return { status: "tersambung", rows };
    }
    const { rows } = await restoreToPrimary(d1, url, { isFirst: true });
    return { status: "tersambung", rows };
  } catch (error) {
    return { status: "gagal", reason: describeError(error) };
  }
}

/** Kata sandi atau alamat Supabase berubah, databasenya tetap sama. */
export async function changePrimaryUrl(d1: D1Database, url: string): Promise<ConnectResult> {
  try {
    const content = await withClient(url, inspectPrimary);
    if (content !== "permata") return { status: "gagal", reason: "Alamat ini bukan database Permata yang sedang dipakai." };
    await d1.batch([d1.prepare(`UPDATE "_State" SET "primaryUrl" = ?1`).bind(sealUrl(url)), addEvent(d1, "Alamat Supabase diganti.")]);
    return { status: "tersambung", rows: 0 };
  } catch (error) {
    return { status: "gagal", reason: describeError(error) };
  }
}
