"use server";

import { AuthError } from "next-auth";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { AccessError } from "@/server/access";
import { runAction, type ActionState } from "@/server/action";
import { getDb } from "@/server/db";
import { DEMO_HOME, demoAccountOf, isDemoAccount, type DemoAccount } from "@/server/demo/persona";
import { createRateLimiter } from "@/server/rate-limit";
import { isDemoEnabled } from "@/server/env";
import { resetDemo } from "@/server/seed/demo";
import { getCurrentUser } from "@/server/session";
import { clientIp } from "@/server/validation/client-ip";

const TEN_MINUTES = 10 * 60_000;
const allowEntry = createRateLimiter("demo-masuk", 60, TEN_MINUTES);
const allowReset = createRateLimiter("demo-reset", 4, TEN_MINUTES);
/** Kelas Demo dipakai bersama, jadi jumlah pengaturan ulang juga dibatasi untuk semua orang. */
const allowAnyReset = createRateLimiter("demo-reset-semua", 12, TEN_MINUTES);

async function openAccount(persona: DemoAccount, redirectTo: string): Promise<never> {
  try {
    await signIn("demo", { persona, redirectTo });
  } catch (error) {
    if (error instanceof AuthError) {
      throw new AccessError(409, "Data demo sedang disiapkan. Coba lagi beberapa detik lagi.");
    }
    throw error;
  }
  redirect(redirectTo);
}

export async function enterDemo(persona: DemoAccount, leaveRealAccount = false): Promise<ActionState> {
  return runAction(async () => {
    if (!isDemoAccount(persona)) throw new AccessError(422, "Peran demo tidak dikenal.");
    if (!(await allowEntry(clientIp(await headers())))) {
      throw new AccessError(409, "Terlalu sering berganti peran. Tunggu 10 menit, lalu coba lagi.");
    }
    const user = await getCurrentUser();
    if (user && !user.isDemoSandbox && leaveRealAccount !== true) {
      throw new AccessError(409, "Akun Anda akan dikeluarkan bila masuk ke Mode Demo. Konfirmasikan terlebih dahulu.");
    }
    await openAccount(persona, DEMO_HOME[persona]);
  });
}

/** `fromTeacher` membawa penguji kembali ke lembar validasi, bukan ke ruang kerja akunnya. */
export async function resetDemoData(fromTeacher = false): Promise<ActionState> {
  if (!isDemoEnabled()) return { error: "Mode Demo tidak tersedia di sini." };
  return runAction(async () => {
    const user = await getCurrentUser();
    if (!(await allowReset(clientIp(await headers()))) || !(await allowAnyReset("semua"))) {
      throw new AccessError(409, "Data demo baru saja diatur ulang beberapa kali. Tunggu 10 menit, lalu coba lagi.");
    }
    await resetDemo(getDb());

    // Id semua akun simulasi berganti, sehingga sesi demo lama tidak berlaku lagi.
    const account = demoAccountOf(user);
    const home = fromTeacher ? DEMO_HOME.teacher : account ? DEMO_HOME[account] : "/demo";
    if (account) await openAccount(account, home);
    if (user?.isDemoSandbox) redirect("/demo");
    refresh();
    return "Data demo sudah kembali seperti semula.";
  });
}
