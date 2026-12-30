"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { homePathFor } from "@/lib/home-path";
import { runAction, type ActionState } from "@/server/action";
import { setUserRole, type roleChangeSchema } from "@/server/admin/users";
import { getDb } from "@/server/db";
import { requireUser } from "@/server/session";

export async function changeRole(input: z.input<typeof roleChangeSchema>): Promise<ActionState> {
  return runAction(async () => {
    const actor = await requireUser("COORDINATOR_ADMIN");
    const updated = await setUserRole(getDb(), actor, input);
    // Koordinator yang menurunkan dirinya sendiri kehilangan akses ke halaman ini.
    if (updated.id === actor.id && updated.role !== "COORDINATOR_ADMIN") redirect(homePathFor(updated.role));
    refresh();
    return "Peran tersimpan.";
  });
}
