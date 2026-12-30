import { AccessError } from "@/server/access";
import { requireCron } from "@/server/cron-auth";
import { runMaintenance } from "@/server/edge/maintenance";
import { getPlatform } from "@/server/edge/platform";
import { respond } from "@/server/http";

/** Hanya untuk Cloudflare Workers: salinan D1 dan pemeriksaan Supabase. */
export function POST(request: Request) {
  return respond(async () => {
    requireCron(request);
    const platform = getPlatform();
    if (!platform) throw new AccessError(404, "Hanya tersedia di Cloudflare Workers.");
    return runMaintenance(platform.d1);
  });
}
