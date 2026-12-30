import { getDb } from "@/server/db";
import { buildToolkitFile } from "@/server/publik/toolkit";

export async function GET(_request: Request, { params }: RouteContext<"/perangkat/[berkas]">) {
  const file = await buildToolkitFile(getDb(), (await params).berkas);
  if (!file) return new Response("Berkas tidak ditemukan.", { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Content-Length": String(file.data.length),
      "Cache-Control": "private, no-cache",
    },
  });
}
