"use server";

import { refresh } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { AccessError } from "@/server/access";
import { runAction, type ActionState } from "@/server/action";
import { getDb } from "@/server/db";
import { getStorage } from "@/server/storage";
import { clientIp } from "@/server/validation/client-ip";
import { allowTokenLookup, TOO_MANY_LOOKUPS } from "@/server/validation/lookup-limit";
import { getInviteFileUrl } from "@/server/validation/sheet";
import { submitValidation, type ValidationInput } from "@/server/validation/submit";

async function readToken(raw: string): Promise<string> {
  if (!(await allowTokenLookup(clientIp(await headers())))) throw new AccessError(409, TOO_MANY_LOOKUPS);
  return z.string().max(200).parse(raw);
}

export async function sendValidation(rawToken: string, input: ValidationInput): Promise<ActionState> {
  const state = await runAction(async () => {
    await submitValidation(getDb(), await readToken(rawToken), input);
    return "Validasi terkirim.";
  });
  // Juga setelah galat: kiriman pertama yang balasannya terputus tampil sebagai tanda terima.
  refresh();
  return state;
}

export async function getFileLink(rawToken: string, fileId: string): Promise<ActionState & { url?: string }> {
  let url: string | undefined;
  const state = await runAction(async () => {
    url = await getInviteFileUrl(getDb(), getStorage, await readToken(rawToken), z.string().max(100).parse(fileId));
  });
  return { ...state, url };
}
