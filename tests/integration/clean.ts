import { Client } from "pg";

/** Mengosongkan database uji sebelum setiap berkas tes, agar datanya tidak bertabrakan. */
const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test")) throw new Error("Hanya database berakhiran _test yang boleh dikosongkan.");

const client = new Client({ connectionString: url });
await client.connect();
const { rows } = await client.query<{ name: string }>(
  `SELECT format('%I.%I', schemaname, tablename) AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
);
if (rows.length > 0) await client.query(`TRUNCATE ${rows.map((row) => row.name).join(", ")} CASCADE`);
await client.end();
