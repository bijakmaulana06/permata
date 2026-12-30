import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createDb } from "../src/server/db-client";
import { exportDeveloperConfig } from "../src/server/seed/developer-config";

/** Menyalin akun Developer dan isian layanan (tetap terenkripsi) untuk image pribadi. */
const target = process.argv[2];
if (!target) throw new Error("Sebutkan berkas tujuan.");
const db = createDb();
const config = await exportDeveloperConfig(db);
await mkdir(path.dirname(target), { recursive: true });
await writeFile(target, JSON.stringify(config), { mode: 0o600 });
console.log(`${config.accounts.length} akun Developer dan ${config.settings.length} isian layanan disalin.`);
await db.$disconnect();
