"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { runAction, type ActionState } from "@/server/action";
import { saveRubric, type rubricInputSchema } from "@/server/admin/rubric";
import { getDb } from "@/server/db";
import { requireUser } from "@/server/session";

export async function updateRubric(input: z.input<typeof rubricInputSchema>): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("COORDINATOR_ADMIN");
    const changed = await saveRubric(getDb(), user, input);
    refresh();
    return changed === 0 ? "Tidak ada perubahan." : `${changed} isian tersimpan.`;
  });
}
