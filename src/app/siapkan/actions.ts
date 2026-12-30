"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AccessError } from "@/server/access";
import { runAction, type ActionState } from "@/server/action";
import { getDb } from "@/server/db";
import { getPlatform } from "@/server/edge/platform";
import { rememberWebUrl } from "@/server/edge/state";
import { createRateLimiter } from "@/server/rate-limit";
import { runSetup, setupSchema } from "@/server/setup";
import { clientIp } from "@/server/validation/client-ip";

const allowSetup = createRateLimiter("penyiapan", 10, 15 * 60_000);

export async function setUp(_state: ActionState, form: FormData): Promise<ActionState> {
  return runAction(async () => {
    if (!(await allowSetup(clientIp(await headers())))) throw new AccessError(403, "Terlalu banyak percobaan. Tunggu 15 menit.");
    const input = setupSchema.safeParse(Object.fromEntries(form));
    if (!input.success) throw new AccessError(422, input.error.issues[0].message);
    if (form.get("password") !== form.get("repeat")) throw new AccessError(422, "Kedua kata sandi belum sama.");
    await runSetup(getDb(), input.data);
    const platform = getPlatform();
    if (platform) await rememberWebUrl(platform.d1);
    redirect("/masuk?siap=1");
  });
}
