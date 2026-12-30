import path from "node:path";
import { defineConfig } from "vitest/config";

/** Memerlukan PostgreSQL. Selalu memakai database terpisah berakhiran `_test`. */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: "tests/integration/setup.ts",
    setupFiles: ["tests/integration/clean.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
