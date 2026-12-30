import { respond } from "@/server/http";
import { uploadContext } from "@/server/upload-context";
import { completeUpload } from "@/server/uploads";

export function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => completeUpload(await uploadContext(), (await params).id));
}
