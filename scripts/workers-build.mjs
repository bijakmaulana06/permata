import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

/** Membangun web untuk Cloudflare Workers ke folder `.open-next`. */
const env = {
  ...process.env,
  PERMATA_TARGET: "workers",
  WRANGLER_SEND_METRICS: "false",
  WRANGLER_HIDE_BANNER: "true",
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ""} --import=${pathToFileURL("scripts/junction.mjs").href}`,
};
const cli = "node_modules/@opennextjs/cloudflare/dist/cli/index.js";
// `populateCache` menaruh halaman statis di antara berkas yang dilayani langsung.
for (const args of [["build", ...process.argv.slice(2)], ["populateCache", "local"]]) {
  const { status } = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit", env });
  if (status !== 0) process.exit(status ?? 1);
}
