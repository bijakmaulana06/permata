import type { NextConfig } from "next";

/** Di Vercel dan `npm run lokal`. Selain itu, web dikemas untuk Docker. */
const isServerless = Boolean(process.env.VERCEL) || process.env.PERMATA_TARGET === "serverless";

const nextConfig: NextConfig = {
  // Menghasilkan server mandiri yang kecil untuk image Docker.
  output: isServerless ? undefined : "standalone",
  poweredByHeader: false,
  // Memungkinkan beberapa sesi masuk bersamaan saat pengembangan.
  allowedDevOrigins: ["*.localhost"],
  turbopack: {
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
