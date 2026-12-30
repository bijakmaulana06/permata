import type { D1Database } from "@cloudflare/workers-types";
import { D1Adapter } from "@/server/edge/d1";

/** Pengganti `@prisma/adapter-pg` saat tes integrasi dijalankan di atas D1. */
export class PrismaPg {
  readonly provider = "postgres" as const;
  readonly adapterName = "permata-d1";
  async connect() {
    return new D1Adapter((globalThis as unknown as { testD1: D1Database }).testD1, "d1");
  }
}
