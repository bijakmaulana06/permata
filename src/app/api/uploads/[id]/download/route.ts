import { getDb } from "@/server/db";
import { respond } from "@/server/http";
import { requireUser } from "@/server/session";
import { getStorage } from "@/server/storage";
import { getDownloadUrl } from "@/server/uploads";

export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => {
    const Location = await getDownloadUrl(getDb(), getStorage, await requireUser(), (await params).id);
    return new Response(null, { status: 302, headers: { Location } });
  });
}
