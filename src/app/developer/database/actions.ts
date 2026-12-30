"use server";

import { refresh } from "next/cache";
import { AccessError } from "@/server/access";
import { runAction, type ActionState } from "@/server/action";
import { getDb } from "@/server/db";
import { connectSupabase, copyNow, parseUrl, useBackup, usePrimary } from "@/server/developer/database";
import { confirmPassword } from "@/server/developer/services";
import { requireUser } from "@/server/session";
import { forgetSettings } from "@/server/settings";

export interface ConnectState extends ActionState {
  /** Supabase sudah berisi data Permata, jadi pengguna harus memilih. */
  needsChoice?: boolean;
}

export async function connectDatabase(form: FormData): Promise<ConnectState> {
  let needsChoice = false;
  const state = await runAction(async () => {
    const user = await requireUser("DEVELOPER");
    const url = parseUrl(String(form.get("url") ?? ""));
    const password = String(form.get("confirm") ?? "");
    if (!password) throw new AccessError(422, "Isi kata sandi Anda untuk menyambungkan.");
    await confirmPassword(getDb(), user, password);
    const result = await connectSupabase(user, url, form.get("intent") === "remote");
    if (result.status === "gagal") throw new AccessError(409, result.reason);
    if (result.status === "pilih") {
      needsChoice = true;
      return;
    }
    forgetSettings();
    refresh();
    return result.rows > 0 ? `Supabase tersambung. ${result.rows} baris disalin.` : "Alamat Supabase diperbarui.";
  });
  return { ...state, needsChoice };
}

const TASKS = { salin: copyNow, cadangan: useBackup, kembali: usePrimary } as const;

export async function runDatabaseTask(task: string): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("DEVELOPER");
    if (!Object.hasOwn(TASKS, task)) throw new AccessError(422, "Perintah tidak dikenal.");
    const message = await TASKS[task as keyof typeof TASKS](user);
    forgetSettings();
    refresh();
    return message;
  });
}
