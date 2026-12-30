"use server";

import { refresh } from "next/cache";
import { AccessError } from "@/server/access";
import { runAction, type ActionState } from "@/server/action";
import { getDb } from "@/server/db";
import { addStaff, renewStaffPassword, type StaffResult } from "@/server/developer/accounts";
import { requireUser } from "@/server/session";

export type StaffState = ActionState & { result?: StaffResult };

async function change(form: FormData, run: (confirm: string) => Promise<StaffResult>): Promise<StaffState> {
  let result: StaffResult | undefined;
  const state = await runAction(async () => {
    const confirm = String(form.get("confirm") ?? "");
    if (!confirm) throw new AccessError(422, "Isi kata sandi Anda untuk menyimpan perubahan.");
    result = await run(confirm);
    refresh();
  });
  return { ...state, result };
}

export async function createStaff(form: FormData): Promise<StaffState> {
  const user = await requireUser("DEVELOPER");
  const text = (key: string) => String(form.get(key) ?? "");
  return change(form, (confirm) =>
    addStaff(getDb(), user, { name: text("name"), email: text("email"), role: text("role") as "LECTURER" }, confirm),
  );
}

export async function renewPassword(form: FormData): Promise<StaffState> {
  const user = await requireUser("DEVELOPER");
  return change(form, (confirm) => renewStaffPassword(getDb(), user, String(form.get("userId") ?? ""), confirm));
}
