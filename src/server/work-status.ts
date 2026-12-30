import { resolveWorkStatus, type WorkStatus } from "@/lib/pedagogy-rules";
import type { Tx } from "./db";

/**
 * Terapkan keputusan gerbang Dosen dan veto Guru Mitra ke status produk.
 * `stagePassed` diisi hanya saat Dosen baru saja memutuskan; selain itu null.
 */
export async function refreshWorkStatus(db: Tx, workId: string, stagePassed: boolean | null): Promise<WorkStatus> {
  // Kunci baris, agar kirim tahap, evaluasi, dan validasi tidak saling menimpa.
  await db.$executeRaw`SELECT 1 FROM "TeamStageWork" WHERE id = ${workId} FOR UPDATE`;
  const work = await db.teamStageWork.findUniqueOrThrow({ where: { id: workId } });
  // Tim yang sudah memperbaiki dan mengirim ulang menunggu keputusan Dosen. Bahaya
  // lama tidak menariknya kembali ke revisi, tetapi tetap menahan kelulusan.
  const isResubmitted = stagePassed === null && work.status === "SUBMITTED" && work.submittedAt !== null;
  const openHazards = await db.productValidation.count({
    where: {
      workId,
      hasHazard: true,
      hazardResolvedAt: null,
      ...(isResubmitted ? { submittedAt: { gte: work.submittedAt! } } : {}),
    },
  });
  const status = resolveWorkStatus({ current: work.status, stagePassed, hasOpenHazard: openHazards > 0 });
  if (status !== work.status) await db.teamStageWork.update({ where: { id: workId }, data: { status } });
  return status;
}
