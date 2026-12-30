import { respond } from "@/server/http";
import { uploadContext } from "@/server/upload-context";
import { signParts, signPartsSchema } from "@/server/uploads";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return respond(async () => {
    const context = await uploadContext();
    const { partNumbers } = signPartsSchema.parse(await request.json());
    return signParts(context, (await params).id, partNumbers);
  });
}
