"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getService, SERVICE_IDS } from "@/lib/service-settings";
import { AccessError } from "@/server/access";
import { runAction, type ActionState } from "@/server/action";
import { getDb } from "@/server/db";
import { checkService } from "@/server/developer/checks";
import { clearService, saveService } from "@/server/developer/services";
import { createRateLimiter } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { loadSettings } from "@/server/settings";

const serviceId = z.enum(SERVICE_IDS);
const allowCheck = createRateLimiter("uji-layanan", 10, 10 * 60_000);

export async function updateService(form: FormData): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("DEVELOPER");
    const id = serviceId.parse(form.get("service"));
    const password = String(form.get("confirm") ?? "");
    if (!password) throw new AccessError(422, "Isi kata sandi Anda untuk menyimpan perubahan.");

    if (form.get("intent") === "clear") {
      const count = await clearService(getDb(), user, id, password);
      refresh();
      return count > 0 ? "Isian dihapus." : "Belum ada isian yang tersimpan di sini.";
    }
    const input = Object.fromEntries(getService(id).fields.map(({ key }) => [key, String(form.get(key) ?? "")]));
    const count = await saveService(getDb(), user, id, input, password);
    refresh();
    return count > 0 ? "Pengaturan tersimpan dan langsung berlaku." : "Tidak ada yang berubah.";
  });
}

export async function testService(id: string): Promise<ActionState> {
  return runAction(async () => {
    const user = await requireUser("DEVELOPER");
    if (!(await allowCheck(user.id))) throw new AccessError(403, "Terlalu banyak pengujian. Tunggu 10 menit.");
    return checkService(user, await loadSettings(getDb()), serviceId.parse(id));
  });
}
