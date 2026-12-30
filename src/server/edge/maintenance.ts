import type { D1Database } from "@cloudflare/workers-types";
import { describeError, openPool } from "./primary";
import { addEvent, openUrl, readState, switchToBackup } from "./state";
import { pushChanges, restoreToPrimary } from "./sync";

/** Supabase harus menjawab dua pemeriksaan berturut-turut sebelum web kembali ke sana. */
const HEALTHY_CHECKS = 2;

/** Dipanggil jadwal di `cadangan/worker.ts`: mengirim salinan, memeriksa Supabase, dan mengembalikan data. */
export async function runMaintenance(d1: D1Database, now = Date.now()): Promise<{ mode: string; copied: number }> {
  await d1.batch([
    d1.prepare(`UPDATE "_State" SET "lastCronAt" = ?1`).bind(now),
    d1.prepare(`DELETE FROM "_Limit" WHERE "resetAt" < ?1`).bind(now),
    d1.prepare(`DELETE FROM "_Event" WHERE "id" <= (SELECT max("id") - 200 FROM "_Event")`),
  ]);
  const state = await readState(d1);
  let copied = 0;
  if (state.mode === "supabase") {
    try {
      await (await openPool(openUrl(state))).end();
    } catch (error) {
      if (!(error as { isOverload?: boolean }).isOverload) await switchToBackup(d1, describeError(error));
      return { mode: (await readState(d1)).mode, copied };
    }
    copied = await pushChanges(d1);
    await d1.prepare(`UPDATE "_State" SET "lastCheckAt" = ?1`).bind(now).run();
  } else if (state.mode === "cadangan" && !state.manual) {
    await checkRecovery(d1, now);
  }
  return { mode: (await readState(d1)).mode, copied };
}

async function checkRecovery(d1: D1Database, now: number) {
  const state = await readState(d1);
  try {
    const url = openUrl(state);
    await (await openPool(url)).end();
    if (state.healthy + 1 >= HEALTHY_CHECKS) {
      await restoreToPrimary(d1, url);
      return;
    }
    await d1.prepare(`UPDATE "_State" SET "healthy" = "healthy" + 1, "lastCheckAt" = ?1`).bind(now).run();
  } catch (error) {
    const reason = describeError(error);
    const update = d1.prepare(`UPDATE "_State" SET "healthy" = 0, "lastCheckAt" = ?1, "lastError" = ?2 WHERE "mode" = 'cadangan'`).bind(now, reason);
    // Sebab yang sama tidak dicatat berulang setiap menit.
    await d1.batch(reason === state.lastError ? [update] : [update, addEvent(d1, `Belum dapat kembali ke Supabase: ${reason.slice(0, 200)}`)]);
  }
}
