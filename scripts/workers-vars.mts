import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";

/** Membuat `.dev.vars` untuk Workers lokal dari `.env`. Berkas yang sudah ada tidak diubah. */
const PORT = process.env.WORKERS_PORT ?? "8787";
if (!existsSync(".dev.vars")) {
  const env = existsSync(".env") ? parse(readFileSync(".env")) : {};
  const random = () => randomBytes(32).toString("base64url");
  const values = {
    APP_URL: `http://localhost:${PORT}`,
    AUTH_URL: `http://localhost:${PORT}`,
    AUTH_TRUST_HOST: "true",
    // Kunci yang sama dengan `.env`, agar isian Developer yang disalin tetap terbaca.
    AUTH_SECRET: env.AUTH_SECRET || random(),
    CRON_SECRET: random(),
    SETUP_CODE: randomBytes(6).toString("hex"),
  };
  writeFileSync(".dev.vars", Object.entries(values).map(([key, value]) => `${key}="${value}"\n`).join(""), { mode: 0o600 });
  console.log("Berkas .dev.vars dibuat.");
}
