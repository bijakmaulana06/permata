import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";
import { startBridge } from "./supabase-bridge.mjs";

/**
 * Menjalankan Permata di mesin Cloudflare Workers lokal. Tidak ada yang dikirim ke Cloudflare.
 * Jadwal setiap menit dipicu dari sini, karena Workers lokal tidak menjalankannya sendiri.
 */
const PORT = process.env.WORKERS_PORT ?? "8787";
const node = process.execPath;
const env = { ...process.env, WRANGLER_SEND_METRICS: "false", WRANGLER_HIDE_BANNER: "true", CI: "1" };
const run = (args) => {
  const { status } = spawnSync(node, args, { stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
};

run(["node_modules/tsx/dist/cli.mjs", "scripts/workers-vars.mts"]);
if (process.argv.includes("--build") || !existsSync(".open-next/worker.js")) run(["scripts/workers-build.mjs"]);
const wrangler = "node_modules/wrangler/bin/wrangler.js";
run([wrangler, "d1", "migrations", "apply", "permata", "--local"]);

const { SETUP_CODE } = parse(readFileSync(".dev.vars"));
const site = `http://localhost:${PORT}`;
console.log(`\nWeb: ${site}\nPenyiapan pertama: ${site}/siapkan (kode: ${SETUP_CODE})\n`);
const bridge = await startBridge();
const child = spawn(node, [wrangler, "dev", "--var", `DB_BRIDGE:${bridge}`, "--port", PORT, "--ip", "127.0.0.1", "--test-scheduled", "--show-interactive-dev-session=false"], { stdio: "inherit", env });
const timer = setInterval(() => fetch(`${site}/cdn-cgi/handler/scheduled`).catch(() => {}), 60_000);
child.on("exit", (code) => {
  clearInterval(timer);
  process.exit(code ?? 0);
});
