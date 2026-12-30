import path from "node:path";
import { defineConfig } from "vitest/config";

/** Penyalinan dan perpindahan antara Supabase (PostgreSQL lokal) dan D1. */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { include: ["tests/d1/**/*.test.ts"], testTimeout: 60_000, hookTimeout: 60_000 },
});
