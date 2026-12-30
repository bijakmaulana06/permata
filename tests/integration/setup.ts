import "dotenv/config";
import { execSync } from "node:child_process";
import { Client } from "pg";

/** Membuat ulang database `<nama>_test`. Database asal tidak pernah disentuh.
 * `TEST_DB_SUFFIX` memisahkan beberapa proses uji yang berjalan bersamaan. */
export default async function setup() {
  const source = process.env.DATABASE_URL;
  if (!source) throw new Error("DATABASE_URL belum diatur.");
  const url = new URL(source);
  const name = `${url.pathname.slice(1).replace(/_test$/, "")}${process.env.TEST_DB_SUFFIX ?? ""}_test`;

  const admin = new Client({ connectionString: Object.assign(new URL(source), { pathname: "/postgres" }).toString() });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${name}"`);
  await admin.end();

  url.pathname = `/${name}`;
  process.env.TEST_DATABASE_URL = url.toString();
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: url.toString() },
    stdio: "pipe",
  });
}
