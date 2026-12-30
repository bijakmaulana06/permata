// Titik mulai image Docker: tunggu database, migrasi, isi data dasar, lalu jalankan web.
import { spawnSync } from "node:child_process";
import { createConnection } from "node:net";

for (const name of ["DATABASE_URL", "AUTH_SECRET"]) {
  if (!process.env[name]) {
    console.error(`${name} belum diisi di .env.`);
    process.exit(1);
  }
}

const { hostname, port } = new URL(process.env.DATABASE_URL);
const reachable = () =>
  new Promise((resolve) => {
    const socket = createConnection({ host: hostname, port: Number(port || 5432) });
    const finish = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(2000, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
for (let tries = 0; !(await reachable()); tries += 1) {
  if (tries >= 60) {
    console.error("Database tidak menjawab setelah dua menit.");
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 2000));
}

function run(cwd, ...args) {
  const { status } = spawnSync(process.execPath, args, { cwd, stdio: "inherit" });
  if (status !== 0) process.exit(status ?? 1);
}
run("/app/setup", "node_modules/prisma/build/index.js", "migrate", "deploy");
run("/app", "setup/seed.mjs");

await import("/app/server.js");
