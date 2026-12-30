import path from "node:path";
import { defineConfig } from "vitest/config";

/** Tes integrasi yang sama, dijalankan di atas D1 lokal. PostgreSQL tidak diperlukan. */
export default defineConfig({
  resolve: {
    alias: [
      { find: "@prisma/adapter-pg", replacement: path.resolve(import.meta.dirname, "tests/d1/adapter-pg.ts") },
      { find: "@", replacement: path.resolve(import.meta.dirname, "src") },
    ],
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    setupFiles: ["tests/d1/setup.ts"],
    testTimeout: 60_000,
    hookTimeout: 120_000,
    maxWorkers: 4,
  },
});
