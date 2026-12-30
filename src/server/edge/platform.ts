import type { D1Database } from "@cloudflare/workers-types";
import { openGateway } from "./gateway";

interface Platform {
  d1: D1Database;
}

let platform: Platform | undefined;

/** Terisi saat web memakai Supabase dan D1, yaitu di Vercel. `null` di Docker. */
export function getPlatform(): Platform | null {
  const { D1_URL, D1_KEY } = process.env;
  if (!D1_URL || !D1_KEY) return null;
  return (platform ??= { d1: openGateway(D1_URL, D1_KEY) });
}
