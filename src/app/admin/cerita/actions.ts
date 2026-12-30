"use server";

import { refresh, revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction, type ActionState } from "@/server/action";
import { getStoryAttachmentUrl, moderateStory, type moderationSchema } from "@/server/admin/stories";
import { getDb } from "@/server/db";
import { requireUser } from "@/server/session";
import { getStorage } from "@/server/storage";

export async function decideStory(input: z.input<typeof moderationSchema>): Promise<ActionState> {
  const state = await runAction(async () => {
    const user = await requireUser("COORDINATOR_ADMIN");
    await moderateStory(getDb(), user, input);
    // Cerita tampil di website publik, yang mungkin tersimpan di cache.
    revalidatePath("/", "layout");
  });
  if (state.error) refresh();
  return state;
}

export async function getAttachmentLink(storyId: string): Promise<ActionState & { url?: string }> {
  let url: string | undefined;
  const state = await runAction(async () => {
    const user = await requireUser("COORDINATOR_ADMIN");
    url = await getStoryAttachmentUrl(getDb(), getStorage, user, z.string().max(100).parse(storyId));
  });
  return { ...state, url };
}
