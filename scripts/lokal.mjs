import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";

/**
 * Mencoba versi Vercel di komputer sendiri. Web berjalan di http://localhost:8787 dan
 * Worker cadangan dengan D1 lokal di port 8788. Tidak ada yang dikirim ke internet,
 * kecuali Supabase bila disambungkan dari halaman Developer.
 */
const PORT = 8787;
const GATE = 8788;
const VARS = ".dev.vars";
const node = process.execPath;
const site = `http://localhost:${PORT}`;
const random = () => randomBytes(32).toString("base64url");

// Kunci yang sama dengan `.env`, agar isian Developer yang disalin tetap terbaca.
const base = existsSync(".env") ? parse(readFileSync(".env")) : {};
const saved = existsSync(VARS) ? parse(readFileSync(VARS)) : {};
const vars = {
  APP_URL: site,
  AUTH_URL: site,
  AUTH_TRUST_HOST: "true",
  AUTH_SECRET: base.AUTH_SECRET || random(),
  CRON_SECRET: random(),
  SETUP_CODE: randomBytes(6).toString("hex"),
  D1_URL: `http://127.0.0.1:${GATE}`,
  D1_KEY: random(),
  ...saved,
};
writeFileSync(VARS, Object.entries(vars).map(([key, value]) => `${key}="${value}"\n`).join(""), { mode: 0o600 });

const env = { ...process.env, ...vars, PERMATA_TARGET: "serverless", WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true", CI: "1" };
const run = (args) => {
  const { status } = spawnSync(node, args, { stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
};
const wrangler = "node_modules/wrangler/bin/wrangler.js";
const next = "node_modules/next/dist/bin/next";
const store = ["--persist-to", ".wrangler/lokal"];
if (process.argv.includes("--build") || !existsSync(".next/BUILD_ID")) run([next, "build"]);
run([wrangler, "d1", "migrations", "apply", "permata", "--local", ...store]);

console.log(`\nWeb: ${site}\nPenyiapan pertama: ${site}/siapkan (kode: SETUP_CODE di ${VARS})\n`);
const children = [
  spawn(node, [wrangler, "dev", "--port", String(GATE), "--ip", "127.0.0.1", "--test-scheduled", "--show-interactive-dev-session=false", ...store], { stdio: "inherit", env }),
  spawn(node, [next, "start", "--port", String(PORT), "--hostname", "127.0.0.1"], { stdio: "inherit", env }),
];
// Workers lokal tidak menjalankan jadwalnya sendiri.
const timer = setInterval(() => fetch(`http://127.0.0.1:${GATE}/cdn-cgi/handler/scheduled`).catch(() => {}), 60_000);
const stop = (code) => {
  clearInterval(timer);
  for (const child of children) child.kill();
  process.exit(code ?? 0);
};
for (const child of children) child.on("exit", stop);
process.on("SIGINT", () => stop(0));
