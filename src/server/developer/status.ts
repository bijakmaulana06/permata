import type { Db } from "@/server/db";
import { getPlatform } from "@/server/edge/platform";
import { readState } from "@/server/edge/state";

// Di Docker cukup di memori proses. Di Workers waktunya dicatat di D1 oleh `runMaintenance`.
const store = globalThis as unknown as { permataCronAt?: Date };

export function markCronRun() {
  store.permataCronAt = new Date();
}

async function cronRunAt(): Promise<Date | null> {
  const platform = getPlatform();
  if (!platform) return store.permataCronAt ?? null;
  const { lastCronAt } = await readState(platform.d1);
  return lastCronAt ? new Date(lastCronAt) : null;
}

/** Hanya angka dan waktu. Isi pengingat dan nama mahasiswa tidak dibuka untuk Developer. */
export async function getReminderStatus(db: Db) {
  const where = { user: { isDemoSandbox: false } };
  const [cronAt, pending, failed, last] = await Promise.all([
    cronRunAt(),
    db.reminderJob.count({ where: { ...where, status: "PENDING" } }),
    db.reminderJob.count({ where: { ...where, status: "FAILED" } }),
    db.reminderJob.aggregate({ where: { ...where, status: "SENT" }, _max: { sentAt: true } }),
  ]);
  return { cronAt, pending, failed, lastSentAt: last._max.sentAt };
}
