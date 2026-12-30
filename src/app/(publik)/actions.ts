"use server";

import { headers } from "next/headers";
import { fieldErrors, storySchema, type StoryField } from "@/components/publik/cerita";
import { runAction, type ActionState } from "@/server/action";
import { AccessError } from "@/server/access";
import { getDb } from "@/server/db";
import { completeStoryAttachment, submitStory, type AttachmentUpload } from "@/server/publik/stories";
import { isStorageEnabled, storyFormMode, verifyTurnstile } from "@/server/publik/story-form";
import { clientIp } from "@/server/validation/client-ip";
import { createRateLimiter } from "@/server/rate-limit";
import { getSettings } from "@/server/settings";
import { createStorage, getStorage } from "@/server/storage";

const allowStory = createRateLimiter("cerita", 5, 60 * 60 * 1000);

function signingSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET belum diatur.");
  return secret;
}

export interface StoryState extends ActionState {
  fields?: Partial<Record<StoryField, string>>;
  upload?: AttachmentUpload;
}

export async function sendStory(input: unknown, turnstileToken: string): Promise<StoryState> {
  const parsed = storySchema.safeParse(input);
  if (!parsed.success) return { error: "Beberapa isian perlu diperbaiki.", fields: fieldErrors(parsed.error) };

  let upload: AttachmentUpload | null = null;
  const state = await runAction(async () => {
    const env = await getSettings();
    const mode = storyFormMode(env, process.env.NODE_ENV);
    if (mode.kind === "UNAVAILABLE") throw new AccessError(409, "Formulir cerita sedang tidak tersedia.");
    const ip = clientIp(await headers());
    const result = await submitStory(getDb(), parsed.data, {
      isAllowed: () => allowStory(ip),
      verifyHuman: async () => mode.kind === "OPEN" || verifyTurnstile(env.TURNSTILE_SECRET_KEY!, String(turnstileToken)),
      storage: isStorageEnabled(env) ? createStorage(env) : null,
      secret: signingSecret(),
    });
    upload = result.upload;
    return "Cerita terkirim dan menunggu pemeriksaan moderator.";
  });
  return upload ? { ...state, upload } : state;
}

export async function finishStoryAttachment(ticket: string): Promise<ActionState> {
  return runAction(async () => {
    await completeStoryAttachment(getDb(), { ticket }, { storage: await getStorage(), secret: signingSecret() });
    return "Lampiran tersimpan.";
  });
}
