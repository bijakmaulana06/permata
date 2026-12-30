// PostgreSQL 16 lokal tanpa Docker, khusus pengembangan. Hentikan dengan Ctrl+C.
import { existsSync } from "node:fs";
import EmbeddedPostgres from "embedded-postgres";

const databaseDir = process.env.LOCAL_DB_DIR ?? ".local-db";
const port = Number(process.env.LOCAL_DB_PORT ?? 54329);
const pg = new EmbeddedPostgres({
  databaseDir,
  port,
  user: "permata",
  password: "permata",
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
  onLog: () => {},
});

const isNew = !existsSync(`${databaseDir}/PG_VERSION`);
if (isNew) await pg.initialise();
await pg.start();
if (isNew) await pg.createDatabase("permata");
console.log(`PostgreSQL siap: postgresql://permata:permata@127.0.0.1:${port}/permata`);

const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
