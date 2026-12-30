import { respond } from "@/server/http";
import { uploadContext } from "@/server/upload-context";
import { cancelUpload, getUploadState } from "@/server/uploads";

type Params = { params: Promise<{ id: string }> };

export function GET(_request: Request, { params }: Params) {
  return respond(async () => getUploadState(await uploadContext(), (await params).id));
}

export function DELETE(_request: Request, { params }: Params) {
  return respond(async () => cancelUpload(await uploadContext(), (await params).id));
}
