import { respond } from "@/server/http";
import { getDb } from "@/server/db";
import { requireUser } from "@/server/session";
import { reportWatch, reportWatchSchema, startWatch, startWatchSchema } from "@/server/student/learning";

/**
 * Laporan pemutar. Route Handler, bukan Server Action, karena dikirim berkala
 * tanpa memuat ulang halaman dan lewat `sendBeacon` saat tab ditutup.
 */
export function POST(request: Request) {
  return respond(async () => {
    const user = await requireUser("STUDENT");
    const body = (await request.json()) as { token?: unknown };
    return body.token === undefined
      ? startWatch(getDb(), user, startWatchSchema.parse(body))
      : reportWatch(getDb(), user, reportWatchSchema.parse(body));
  });
}
