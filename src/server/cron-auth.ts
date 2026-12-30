import { createHash, timingSafeEqual } from "node:crypto";
import { AccessError } from "./access";
import { getEnv } from "./env";

const digest = (value: string) => createHash("sha256").update(value).digest();

export function requireCron(request: Request) {
  const { CRON_SECRET } = getEnv();
  const given = request.headers.get("authorization") ?? "";
  if (!CRON_SECRET || !timingSafeEqual(digest(given), digest(`Bearer ${CRON_SECRET}`))) {
    throw new AccessError(401, "Tidak diizinkan.");
  }
}
