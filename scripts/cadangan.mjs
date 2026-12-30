import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";

/**
 * Memasang Worker cadangan dan D1 di akun Cloudflare Anda, lalu menulis `.vercel.env`
 * berisi semua isian untuk Vercel. Aman dijalankan ulang: kunci yang sudah ada dipakai lagi.
 * Masuk lebih dulu dengan `npx wrangler login`.
 */
const FILE = ".vercel.env";
const CONFIG = "wrangler.jsonc";
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true" };
function wrangler(args, options = {}) {
  const result = spawnSync(process.execPath, ["node_modules/wrangler/bin/wrangler.js", ...args], { encoding: "utf8", env, stdio: ["pipe", "pipe", "inherit"], ...options });
  if (result.status !== 0) {
    if (result.stdout) console.error(result.stdout);
    process.exit(result.status ?? 1);
  }
  return result.stdout;
}

const find = () => JSON.parse(wrangler(["d1", "list", "--json"])).find((db) => db.name === "permata");
let database = find();
if (!database) {
  console.log("Membuat database D1 di Asia Pasifik…");
  wrangler(["d1", "create", "permata", "--location", "apac"]);
  database = find();
}
const config = readFileSync(CONFIG, "utf8");
writeFileSync(CONFIG, config.replace(/"database_id": "[^"]*"/, `"database_id": "${database.uuid}"`));
console.log("Menyiapkan tabel…");
wrangler(["d1", "migrations", "apply", "permata", "--remote"], { env: { ...env, CI: "1" } });

const random = () => randomBytes(32).toString("base64url");
const saved = existsSync(FILE) ? parse(readFileSync(FILE)) : {};
// Dua isian pertama tidak rahasia: web dibangun untuk Vercel dan mempercayai alamat dari Vercel.
const vars = { PERMATA_TARGET: "serverless", AUTH_TRUST_HOST: "true", AUTH_SECRET: random(), CRON_SECRET: random(), SETUP_CODE: randomBytes(8).toString("hex"), D1_KEY: random(), ...saved };
const save = () => writeFileSync(FILE, Object.entries(vars).map(([key, value]) => `${key}="${value}"\n`).join(""), { mode: 0o600 });
save();

console.log("Memasang Worker…");
const output = wrangler(["deploy"]);
console.log(output);
wrangler(["secret", "bulk"], { input: JSON.stringify({ D1_KEY: vars.D1_KEY, CRON_SECRET: vars.CRON_SECRET }) });
const url = output.match(/https:\/\/[\w.-]+\.workers\.dev/)?.[0];
if (!url) {
  console.error("Alamat Worker tidak ditemukan. Aktifkan subdomain workers.dev di dasbor Cloudflare, lalu jalankan lagi.");
  process.exit(1);
}
vars.D1_URL = url;
save();
console.log(`\nSelesai. Isi ${FILE} siap ditempel ke Environment Variables di Vercel. Jangan bagikan berkas itu.`);
