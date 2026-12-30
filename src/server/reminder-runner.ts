import { formatWib, isReminderDue } from "@/lib/reminders";
import type { Db } from "./db";
import { MailError, type SendMail } from "./mail";

const DAY = 86_400_000;
const RETRY_DELAY = 5 * 60_000;
const MAX_TRIES = 3;
const BATCH = 200;

export interface ReminderRun {
  queued: number;
  sent: number;
  retried: number;
  failed: number;
  skipped: number;
}

/**
 * Dijalankan cron setiap lima menit. Aman bila dua proses berjalan bersamaan:
 * kunci unik mencegah antrean ganda, dan klaim atomik mencegah kirim ganda.
 */
export async function runReminders(
  db: Db,
  options: { now: Date; appUrl: string; sendMail: SendMail | null },
): Promise<ReminderRun> {
  const { now } = options;
  const run: ReminderRun = { queued: await queueScheduled(db, now), sent: 0, retried: 0, failed: 0, skipped: 0 };

  const jobs = await db.reminderJob.findMany({
    where: { status: "PENDING", scheduledFor: { lte: now } },
    orderBy: { scheduledFor: "asc" },
    take: BATCH,
    include: { user: true, meeting: true },
  });
  for (const job of jobs) {
    // Klaim: percobaan berikutnya dijadwalkan dulu, sehingga proses yang mati
    // di tengah jalan tidak menghilangkan pengingat.
    const claimed = await db.reminderJob.updateMany({
      where: { id: job.id, status: "PENDING", tries: job.tries },
      data: { tries: { increment: 1 }, scheduledFor: new Date(now.getTime() + RETRY_DELAY) },
    });
    if (claimed.count === 0) continue;

    if (job.meeting.startsAt && job.meeting.startsAt <= now) {
      await db.reminderJob.update({ where: { id: job.id }, data: { status: "SKIPPED" } });
      run.skipped += 1;
      continue;
    }

    const title = `Persiapan pertemuan ${job.meeting.number}: ${job.meeting.shortTitle}`;
    if (job.tries === 0) {
      await db.notification.create({
        data: { userId: job.userId, title, body: job.message, href: "/mahasiswa" },
      });
    }
    try {
      // Alamat akun demo tidak nyata, jadi cukup notifikasi in-app.
      if (options.sendMail && !job.user.isDemoSandbox) {
        await options.sendMail({
          to: job.user.email,
          idempotencyKey: `pengingat/${job.id}`,
          subject: title,
          text: `${job.message}\n\nLanjutkan belajar: ${new URL("/mahasiswa", options.appUrl)}`,
        });
      }
      await db.reminderJob.update({ where: { id: job.id }, data: { status: "SENT", sentAt: now, lastError: null } });
      run.sent += 1;
    } catch (error) {
      if (error instanceof MailError && error.retryAt) {
        // Jatah kirim habis bukan salah surat ini: ditunda tanpa menghabiskan percobaan.
        // `tries` tetap 1 agar notifikasi in-app tidak dibuat dua kali.
        await db.reminderJob.update({
          where: { id: job.id },
          data: { tries: 1, scheduledFor: error.retryAt, lastError: error.message.slice(0, 500) },
        });
        run.retried += 1;
        continue;
      }
      const isLast = job.tries + 1 >= MAX_TRIES;
      await db.reminderJob.update({
        where: { id: job.id },
        data: {
          status: isLast ? "FAILED" : "PENDING",
          lastError: (error instanceof Error ? error.message : String(error)).slice(0, 500),
        },
      });
      run[isLast ? "failed" : "retried"] += 1;
    }
  }
  return run;
}

/** Mengantre satu pengingat per pertemuan bagi mahasiswa yang belum Siap. */
async function queueScheduled(db: Db, now: Date): Promise<number> {
  const meetings = await db.meeting.findMany({
    where: {
      startsAt: { gt: now, lte: new Date(now.getTime() + 2 * DAY) },
      opensAt: { lte: now },
      units: { some: { isRequired: true } },
      class: { archivedAt: null, isDemoSandbox: false },
    },
    include: {
      units: { where: { isRequired: true } },
      class: { include: { enrollments: { where: { isActive: true, reminderChoice: { not: "OFF" } } } } },
    },
  });

  let queued = 0;
  for (const meeting of meetings) {
    const startsAt = meeting.startsAt!;
    const due = meeting.class.enrollments.filter((e) => isReminderDue(startsAt, e.reminderChoice, now));
    if (due.length === 0) continue;

    const unitIds = meeting.units.map((link) => link.unitId);
    const ready = await db.unitReadiness.groupBy({
      by: ["userId"],
      where: { unitId: { in: unitIds }, isReady: true, userId: { in: due.map((e) => e.userId) } },
      _count: true,
    });
    const readyIds = new Set(ready.filter((row) => row._count === unitIds.length).map((row) => row.userId));
    const result = await db.reminderJob.createMany({
      data: due
        .filter((enrollment) => !readyIds.has(enrollment.userId))
        .map((enrollment) => ({
          userId: enrollment.userId,
          meetingId: meeting.id,
          origin: "SCHEDULED" as const,
          dedupeKey: `scheduled:${meeting.id}:${enrollment.userId}`,
          scheduledFor: now,
          message: `Tinggal sedikit lagi sebelum kelas ${formatWib(startsAt)}. Lanjutkan dari bagian terakhir Anda.`,
        })),
      skipDuplicates: true,
    });
    queued += result.count;
  }
  return queued;
}
