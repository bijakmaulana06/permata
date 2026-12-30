import type { D1Database } from "@cloudflare/workers-types";
import { Client } from "pg";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { changePrimaryUrl, connectPrimary, preparePrimary } from "@/server/edge/connect";
import { D1Adapter } from "@/server/edge/d1";
import { createRouter } from "@/server/edge/router";
import { keyOf, keyText, readD1, readPg, writeD1, type Changes } from "@/server/edge/rows";
import { TABLES } from "@/server/edge/schema";
import { openUrl, readState, switchToBackup } from "@/server/edge/state";
import { pushChanges, restoreToPrimary } from "@/server/edge/sync";
import { resetDemo } from "@/server/seed/demo";
import { openD1 } from "./local";

process.env.AUTH_SECRET = "rahasia-khusus-pengujian-permata";
const base = process.env.SYNC_TEST_PG ?? "postgresql://permata:permata@127.0.0.1:54329/postgres";
const name = "permata_sync_test";
const url = Object.assign(new URL(base), { pathname: `/${name}` }).toString();

let d1: D1Database;
let pg: Client;
let start: Changes[];
const clients: PrismaClient[] = [];
const via = (adapter: unknown) => {
  const client = new PrismaClient({ adapter: adapter as never, transactionOptions: { timeout: 60_000 } });
  clients.push(client);
  return client;
};
const web = () => via(createRouter(d1, () => {}));
const direct = (mode: "d1" | "cadangan") => via({ provider: "postgres", adapterName: "d1", connect: async () => new D1Adapter(d1, mode) });

/** Isi semua tabel di kedua database harus sama persis. */
async function expectSame() {
  for (const table of Object.keys(TABLES)) {
    const dump = (rows: Record<string, unknown>[]) => rows.map((row) => [keyText(keyOf(table, row)), row]).sort((a, b) => ((a[0] as string) < (b[0] as string) ? -1 : 1));
    expect(dump(await readD1(d1, table)), table).toEqual(dump(await readPg(pg, table)));
  }
}
const conflicts = async () => (await d1.prepare(`SELECT "tbl", "kept", "lost" FROM "_Conflict"`).all<{ tbl: string; kept: string | null; lost: string }>()).results;

async function admin(run: (client: Client) => Promise<unknown>) {
  const client = new Client({ connectionString: base });
  await client.connect();
  await run(client);
  await client.end();
}

beforeAll(async () => {
  await admin(async (client) => {
    await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${name}"`);
  });
  d1 = openD1();
  await resetDemo(direct("d1"));
  start = await Promise.all(Object.keys(TABLES).map(async (table) => ({ table, upserts: await readD1(d1, table), deletes: [] })));
});
beforeEach(async () => {
  await pg?.end().catch(() => {});
  pg = new Client({ connectionString: url });
  pg.on("error", () => {});
  await pg.connect();
  await pg.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  d1 = openD1();
  await d1.batch([d1.prepare("PRAGMA defer_foreign_keys = on"), ...writeD1(d1, start), d1.prepare(`DELETE FROM "_Change"`)]);
  expect(await connectPrimary(d1, url)).toMatchObject({ status: "tersambung" });
}, 60_000);
afterAll(async () => {
  await pg?.end();
  await Promise.all(clients.map((client) => client.$disconnect()));
});

it("mengisi Supabase kosong dari D1 dan mengunci Data API", async () => {
  expect((await readState(d1)).mode).toBe("supabase");
  await expectSame();
  const { rows } = await pg.query(`SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' AND NOT relrowsecurity`);
  expect(rows).toEqual([]);
  expect(JSON.stringify(await readState(d1))).not.toContain("permata:permata");
});

it("menyalin tambah, ubah, hapus, dan hapus berantai ke D1", async () => {
  const db = web();
  const user = await db.user.create({ data: { name: "Budi", email: "budi@uji.test" } });
  const room = await db.classroom.create({ data: { name: "A", courseName: "B", semester: "C", joinCode: "UJI-1" } });
  await db.enrollment.create({ data: { classId: room.id, userId: user.id } });
  await pushChanges(d1);
  await expectSame();
  await db.classroom.delete({ where: { id: room.id } });
  await db.user.update({ where: { id: user.id }, data: { name: "Budi Baru" } });
  await pushChanges(d1);
  await expectSame();
  expect((await pg.query(`SELECT 1 FROM "_Change"`)).rows).toEqual([]);
});

it("menyalin dua baris yang bertukar nilai unik", async () => {
  const [a, b] = (await pg.query<{ id: string }>(`SELECT id FROM "Unit" ORDER BY "classId", number LIMIT 2`)).rows;
  await pg.query("BEGIN");
  for (const [id, n] of [[a.id, 901], [b.id, 1], [a.id, 2]] as const) {
    await pg.query(`UPDATE "Unit" SET number = $2 WHERE id = $1`, [id, n === 1 ? 902 : n]);
  }
  await pg.query(`UPDATE "Unit" SET number = 1 WHERE id = $1`, [b.id]);
  await pg.query("COMMIT");
  await pushChanges(d1);
  await expectSame();
});

it("pindah ke D1 saat Supabase mati, tetap menulis, lalu menggabungkan", async () => {
  const user = await web().user.create({ data: { name: "Ayu", email: "ayu@uji.test" } });
  await pushChanges(d1);
  await admin((client) => client.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS false`));
  try {
    const db = web();
    expect(await db.user.findUnique({ where: { id: user.id } })).toMatchObject({ name: "Ayu" });
    expect((await readState(d1)).mode).toBe("cadangan");
    await db.user.update({ where: { id: user.id }, data: { name: "Ayu Lestari" } });
    await db.classroom.create({ data: { name: "K", courseName: "L", semester: "M", joinCode: "MATI-1", enrollments: { create: { userId: user.id } } } });
    await expect(
      db.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { name: "Batal" } });
        await tx.user.create({ data: { name: "Batal", email: "batal@uji.test" } });
        throw new Error("batal");
      }),
    ).rejects.toThrow("batal");
    await expect(restoreToPrimary(d1, url)).rejects.toThrow();
    expect((await readState(d1)).mode).toBe("cadangan");
  } finally {
    await admin((client) => client.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS true`));
  }
  expect(await restoreToPrimary(d1, url)).toMatchObject({ conflicts: 0 });
  await expectSame();
  const db = web();
  expect(await db.user.findUnique({ where: { id: user.id } })).toMatchObject({ name: "Ayu Lestari" });
  expect(await db.user.count({ where: { email: "batal@uji.test" } })).toBe(0);
  expect(await db.classroom.count({ where: { joinCode: "MATI-1" } })).toBe(1);
  expect((await d1.prepare(`SELECT 1 FROM "_Change"`).all()).results).toEqual([]);
});

it("satu klien yang hidup lama mengikuti Supabase yang mati dan kembali", async () => {
  const db = web();
  const user = await db.user.create({ data: { name: "Dewi", email: "dewi@uji.test" } });
  await pushChanges(d1);
  await admin((client) => client.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS false`));
  await admin((client) => client.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${name}'`));
  try {
    expect(await db.user.findUnique({ where: { id: user.id } })).toMatchObject({ name: "Dewi" });
    expect((await readState(d1)).mode).toBe("cadangan");
    await db.$transaction(async (tx) => tx.user.update({ where: { id: user.id }, data: { name: "Dewi D1" } }));
  } finally {
    await admin((client) => client.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS true`));
  }
  await restoreToPrimary(d1, url);
  // Klien belum tahu web sudah kembali ke Supabase, tetapi penulisannya tidak boleh hilang.
  await db.user.update({ where: { id: user.id }, data: { name: "Dewi Kembali" } });
  pg = new Client({ connectionString: url });
  await pg.connect();
  expect((await pg.query(`SELECT name FROM "User" WHERE id = $1`, [user.id])).rows).toEqual([{ name: "Dewi Kembali" }]);
  await expect(db.user.create({ data: { name: "Ganda", email: "dewi@uji.test" } })).rejects.toThrow("Unique constraint");
});

it("memakai isi D1 saat bentrok dan menyimpan isi Supabase", async () => {
  const db = web();
  const user = await db.user.create({ data: { name: "Awal", email: "awal@uji.test" } });
  await pushChanges(d1);
  // Tersimpan di Supabase tepat sebelum putus, belum sempat disalin.
  await db.user.update({ where: { id: user.id }, data: { name: "Dari Supabase" } });
  await db.user.create({ data: { name: "Ekor", email: "ekor@uji.test" } });
  const twin = await db.user.create({ data: { name: "Kembar S", email: "kembar@uji.test" } });
  const room = await db.classroom.create({ data: { name: "S", courseName: "S", semester: "S", joinCode: "S-1" } });
  await db.enrollment.create({ data: { classId: room.id, userId: twin.id } });

  await switchToBackup(d1, "uji");
  const backup = direct("cadangan");
  await backup.user.update({ where: { id: user.id }, data: { name: "Dari D1" } });
  await backup.user.create({ data: { name: "Kembar D", email: "kembar@uji.test" } });
  await restoreToPrimary(d1, url);

  await expectSame();
  const after = web();
  expect(await after.user.findUnique({ where: { id: user.id } })).toMatchObject({ name: "Dari D1" });
  expect(await after.user.findUnique({ where: { email: "kembar@uji.test" } })).toMatchObject({ name: "Kembar D" });
  // Yang tidak bentrok tidak hilang.
  expect(await after.user.count({ where: { email: "ekor@uji.test" } })).toBe(1);
  const lost = (await conflicts()).map(({ tbl, lost }) => `${tbl}:${(JSON.parse(lost) as { name?: string }).name ?? ""}`).sort();
  expect(lost).toEqual(["Enrollment:", "User:Dari Supabase", "User:Kembar S"]);
});

it("memulihkan induk yang terhapus di Supabase bila D1 menulis anaknya", async () => {
  const db = web();
  const room = await db.classroom.create({ data: { name: "I", courseName: "I", semester: "I", joinCode: "I-1" } });
  const user = await db.user.create({ data: { name: "Cici", email: "cici@uji.test" } });
  await pushChanges(d1);
  await db.classroom.delete({ where: { id: room.id } });
  await switchToBackup(d1, "uji");
  await direct("cadangan").enrollment.create({ data: { classId: room.id, userId: user.id } });
  await restoreToPrimary(d1, url);
  await expectSame();
  expect(await web().enrollment.count({ where: { classId: room.id } })).toBe(1);
});

it("menghapus di Supabase apa yang dihapus di D1", async () => {
  const db = web();
  const room = await db.classroom.create({ data: { name: "H", courseName: "H", semester: "H", joinCode: "H-1" } });
  await pushChanges(d1);
  await switchToBackup(d1, "uji");
  const backup = direct("cadangan");
  await backup.classroom.delete({ where: { id: room.id } });
  await resetDemo(backup);
  await restoreToPrimary(d1, url);
  await expectSame();
  expect(await web().classroom.count({ where: { id: room.id } })).toBe(0);
});

it("membatalkan transaksi D1 yang penulisnya mati", async () => {
  await switchToBackup(d1, "uji");
  const before = await d1.prepare(`SELECT count(*) n FROM "User"`).first();
  const adapter = new D1Adapter(d1, "cadangan");
  const tx = await adapter.startTransaction();
  const insert = { sql: `INSERT INTO "public"."User" ("id","email","updatedAt") VALUES ($1,$2,$3)`, argTypes: [] };
  await tx.executeRaw({ ...insert, args: ["mati", "mati@uji.test", "2026-01-01T00:00:00.000Z"] });
  await d1.prepare(`UPDATE "_State" SET "lockUntil" = 1`).run();
  await adapter.executeRaw({ ...insert, args: ["hidup", "hidup@uji.test", "2026-01-01T00:00:00.000Z"] });
  expect(await d1.prepare(`SELECT count(*) n FROM "User"`).first()).toEqual({ n: (before as { n: number }).n + 1 });
  await expect(tx.executeRaw({ ...insert, args: ["telat", "telat@uji.test", "2026-01-01T00:00:00.000Z"] })).rejects.toThrow();
  await expect(tx.commit()).rejects.toThrow();
});

it("meminta pilihan bila Supabase sudah berisi data Permata", async () => {
  await web().user.create({ data: { name: "Lama", email: "lama@uji.test" } });
  d1 = openD1();
  expect(await connectPrimary(d1, url)).toEqual({ status: "pilih" });
  expect((await readState(d1)).mode).toBe("d1");
  expect(await connectPrimary(d1, url, true)).toMatchObject({ status: "tersambung" });
  await expectSame();
  expect(await changePrimaryUrl(d1, url)).toMatchObject({ status: "tersambung" });
});

it("pindah ke proyek Supabase kosong, dan kembali bila gagal", async () => {
  const other = `${name}_baru`;
  const otherUrl = Object.assign(new URL(base), { pathname: `/${other}` }).toString();
  await admin(async (client) => {
    await client.query(`DROP DATABASE IF EXISTS "${other}" WITH (FORCE)`);
    await client.query(`CREATE DATABASE "${other}"`);
  });
  const db = web();
  const user = await db.user.create({ data: { name: "Pindah", email: "pindah@uji.test" } });
  await pushChanges(d1);

  // Pemicu ini menggagalkan pemindahan setelah web beralih ke D1.
  const fresh = new Client({ connectionString: otherUrl });
  await fresh.connect();
  await preparePrimary(fresh);
  await fresh.query(`CREATE FUNCTION tolak() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'penuh'; END $$`);
  await fresh.query(`CREATE TRIGGER tolak BEFORE INSERT ON "User" FOR EACH ROW EXECUTE FUNCTION tolak()`);
  expect(await changePrimaryUrl(d1, otherUrl)).toMatchObject({ status: "gagal" });
  expect(await readState(d1)).toMatchObject({ mode: "supabase", manual: 0 });
  expect(openUrl(await readState(d1))).toBe(url);
  await expectSame();

  await fresh.query(`DROP TRIGGER tolak ON "User"`);
  expect(await changePrimaryUrl(d1, otherUrl)).toMatchObject({ status: "tersambung" });
  expect(openUrl(await readState(d1))).toBe(otherUrl);
  expect((await fresh.query(`SELECT name FROM "User" WHERE id = $1`, [user.id])).rows).toEqual([{ name: "Pindah" }]);
  await web().user.update({ where: { id: user.id }, data: { name: "Di Rumah Baru" } });
  await pushChanges(d1);
  const old = pg;
  pg = fresh;
  await expectSame();

  // Proyek lama masih berisi data Permata yang sudah tertinggal.
  expect(await changePrimaryUrl(d1, url)).toMatchObject({ status: "gagal" });
  expect(openUrl(await readState(d1))).toBe(otherUrl);

  // Pindah juga dapat dimulai saat web sudah dipindahkan ke D1, dan kegagalan membiarkannya di D1.
  await old.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public");
  await switchToBackup(d1, "uji", true);
  await web().user.update({ where: { id: user.id }, data: { name: "Ditulis di D1" } });
  await fresh.query(`INSERT INTO "_Change" ("tbl", "pk") VALUES ('User', $1)`, [JSON.stringify([user.id])]);
  expect(await changePrimaryUrl(d1, url)).toMatchObject({ status: "gagal" });
  expect(await readState(d1)).toMatchObject({ mode: "cadangan", manual: 1 });
  expect(openUrl(await readState(d1))).toBe(otherUrl);
  await fresh.query(`DELETE FROM "_Change"`);
  expect(await changePrimaryUrl(d1, url)).toMatchObject({ status: "tersambung" });
  expect(await readState(d1)).toMatchObject({ mode: "supabase", manual: 0 });
  expect(openUrl(await readState(d1))).toBe(url);
  pg = old;
  expect((await pg.query(`SELECT name FROM "User" WHERE id = $1`, [user.id])).rows).toEqual([{ name: "Ditulis di D1" }]);
  await expectSame();
  await fresh.end();
  await admin((client) => client.query(`DROP DATABASE "${other}" WITH (FORCE)`));
});

it("tidak menyentuh database yang memuat aplikasi lain", async () => {
  await pg.query(`DROP SCHEMA public CASCADE; CREATE SCHEMA public; CREATE TABLE "User" (id int); INSERT INTO "User" VALUES (1)`);
  d1 = openD1();
  expect(await connectPrimary(d1, url, true)).toMatchObject({ status: "gagal" });
  expect(await changePrimaryUrl(d1, url)).toMatchObject({ status: "gagal" });
  expect((await pg.query(`SELECT count(*)::int n FROM pg_tables WHERE schemaname = 'public'`)).rows[0].n).toBe(1);
});
