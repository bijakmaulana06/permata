import { requireUser } from "./session";
import { getDb } from "./db";
import { getStorage } from "./storage";
import type { UploadContext } from "./uploads";

export async function uploadContext(): Promise<UploadContext> {
  const user = await requireUser();
  return { user, db: getDb(), storage: await getStorage() };
}
