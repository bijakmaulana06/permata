import type { NextConfig } from "next";

/** Diisi `npm run workers` dan `npm run deploy`. */
const isWorkers = process.env.PERMATA_TARGET === "workers";

/** Alat pengembangan dan folder lokal. Tidak dipakai server, dan memperlambat pengemasan. */
const NOT_FOR_SERVER = [
  ...["tests", "scripts", "docker", "d1", "assets-src", ".local-db", ".wrangler", ".open-next", "prisma"].map((name) => `./${name}/**`),
  "./.env*",
  "./.dev.vars",
  ...[
    "@babel", "@cloudflare", "@dimforge", "@dotenvx", "@electric-sql", "@embedded-postgres", "@esbuild", "@eslint", "@mediapipe", "@next/eslint-plugin-next", "@opennextjs",
    "@prisma/{engines,config,dev,fetch-engine,get-platform,studio-core}", "@tailwindcss", "@types", "@typescript-eslint", "@visx",
    "@vitest", "caniuse-lite", "effect", "es-abstract", "esbuild", "eslint", "eslint-*", "fast-check", "miniflare", "prisma",
    "remeda", "tailwindcss", "tsx", "typescript", "unenv", "vite", "vitest", "workerd", "wrangler",
  ].map((name) => `./node_modules/${name}/**`),
];

const nextConfig: NextConfig = {
  outputFileTracingExcludes: { "/*": NOT_FOR_SERVER },
  // Menghasilkan server mandiri yang kecil untuk image Docker.
  output: "standalone",
  poweredByHeader: false,
  // Memungkinkan beberapa sesi masuk bersamaan saat pengembangan.
  allowedDevOrigins: ["*.localhost"],
  turbopack: {
    resolveAlias: isWorkers ? { "@/generated/prisma/client": "./src/generated/prisma-workers/client.ts" } : {},
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        // Alamatnya memuat token undangan.
        source: "/validasi/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Robots-Tag", value: "noindex" },
        ],
      },
    ];
  },
};

export default nextConfig;
