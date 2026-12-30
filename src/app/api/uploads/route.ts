import { respond } from "@/server/http";
import { uploadContext } from "@/server/upload-context";
import { startUpload, startUploadSchema } from "@/server/uploads";

export function POST(request: Request) {
  return respond(async () => {
    const context = await uploadContext();
    return startUpload(context, startUploadSchema.parse(await request.json()));
  });
}
