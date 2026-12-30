import { isWorkEditable, type SubmissionBlocker, type SubmissionInput } from "@/lib/pedagogy-rules";
import { AccessError, getWorkAccess, type CurrentUser } from "@/server/access";
import type { Db, Tx } from "@/server/db";
import { getWritableClass } from "./classes";

/** Tim aktif mahasiswa di satu kelas, beserta rekan aktifnya. Null bila belum dibagi. */
export async function getActiveTeam(db: Db | Tx, user: CurrentUser, classId: string) {
  const membership = await db.teamMembership.findFirst({
    where: {
      userId: user.id,
      leftAt: null,
      team: {
        classId,
        class: { isDemoSandbox: user.isDemoSandbox, enrollments: { some: { userId: user.id, isActive: true } } },
      },
    },
    include: {
      team: {
        include: {
          members: {
            where: { leftAt: null },
            orderBy: { joinedAt: "asc" },
            include: { user: { select: { id: true, name: true } } },
          },
        },
      },
    },
  });
  return membership?.team ?? null;
}
export type ActiveTeam = NonNullable<Awaited<ReturnType<typeof getActiveTeam>>>;

export const memberName = (member: { user: { name: string | null } }) => member.user.name ?? "Mahasiswa";

/** Tahap pertama selalu terbuka. Tahap berikutnya terbuka setelah tahap sebelumnya lulus. */
export async function isStageOpen(db: Db | Tx, teamId: string, classId: string, stageNumber: number) {
  if (stageNumber === 1) return true;
  const previous = await db.teamStageWork.findFirst({
    where: { teamId, stage: { classId, number: stageNumber - 1 } },
  });
  return previous?.status === "PASSED";
}

/** Ruang kerja tahap dibuat saat pertama kali dibutuhkan. Aman bila dua anggota membukanya bersamaan. */
export async function ensureWork(db: Db | Tx, teamId: string, stage: { id: string; classId: string; number: number }) {
  if (!(await isStageOpen(db, teamId, stage.classId, stage.number))) {
    throw new AccessError(409, `Tahap ${stage.number} terbuka setelah tahap sebelumnya dinyatakan lulus.`);
  }
  await db.teamStageWork.createMany({ data: { teamId, stageId: stage.id }, skipDuplicates: true });
  return db.teamStageWork.findUniqueOrThrow({ where: { teamId_stageId: { teamId, stageId: stage.id } } });
}

/**
 * Pintu semua perubahan ruang tim: anggota aktif, kelas belum diarsipkan, tahap
 * terbuka, dan baris dikunci sampai transaksi selesai.
 */
export async function lockWork(tx: Tx, user: CurrentUser, workId: string, options: { editable: boolean }) {
  const { work, access } = await getWorkAccess(tx as Db, user, workId);
  if (access !== "MEMBER") throw new AccessError(403, "Hanya anggota tim yang dapat mengubah ruang kerja ini.");
  await getWritableClass(tx, user, work.team.classId);
  await tx.$executeRaw`SELECT 1 FROM "TeamStageWork" WHERE id = ${workId} FOR UPDATE`;
  const fresh = await tx.teamStageWork.findUniqueOrThrow({ where: { id: workId }, include: { stage: true } });
  if (!(await isStageOpen(tx, fresh.teamId, fresh.stage.classId, fresh.stage.number))) {
    throw new AccessError(409, "Tahap ini belum terbuka untuk tim Anda.");
  }
  if (options.editable && !isWorkEditable(fresh.status)) {
    throw new AccessError(409, "Produk sudah dikirim dan hanya dapat dibaca. Tunggu Dosen meminta perbaikan.");
  }
  return fresh;
}

/** Fakta untuk mesin aturan: apa yang sudah lengkap pada satu tahap. */
export async function loadSubmissionInput(db: Db | Tx, workId: string): Promise<SubmissionInput> {
  const work = await db.teamStageWork.findUniqueOrThrow({
    where: { id: workId },
    include: {
      aiNotes: true,
      files: { where: { status: "READY" } },
      team: { include: { members: { where: { leftAt: null } } } },
    },
  });
  const activeMemberIds = work.team.members.map((member) => member.userId);
  const indicatorCount = await db.skillIndicator.count();
  const sheets = await db.skillScore.groupBy({
    by: ["assessorId", "studentId", "source"],
    where: {
      stageId: work.stageId,
      source: { in: ["SELF", "PEER"] },
      assessorId: { in: activeMemberIds },
      studentId: { in: activeMemberIds },
    },
    _count: true,
  });
  const complete = sheets.filter((sheet) => sheet._count === indicatorCount);
  return {
    status: work.status,
    tpack: { content: work.tpackContent, pedagogy: work.tpackPedagogy, technology: work.tpackTechnology },
    aiNotes: work.aiNotes,
    readyFileCount: work.files.length,
    activeMemberIds,
    selfAssessedIds: complete.filter((sheet) => sheet.source === "SELF").map((sheet) => sheet.assessorId),
    peerAssessments: complete
      .filter((sheet) => sheet.source === "PEER")
      .map(({ assessorId, studentId }) => ({ assessorId, studentId })),
  };
}

/** Kalimat untuk setiap syarat yang belum terpenuhi, lengkap dengan nama anggotanya. */
export function describeBlocker(
  blocker: SubmissionBlocker,
  input: Pick<SubmissionInput, "tpack">,
  nameOf: (id: string) => string,
): { text: string; members: string[] } {
  switch (blocker.code) {
    case "READ_ONLY":
      return { text: "Produk sudah dikirim dan hanya dapat dibaca.", members: [] };
    case "TPACK_INCOMPLETE": {
      const parts = [
        ["isi", input.tpack.content],
        ["pedagogi", input.tpack.pedagogy],
        ["teknologi", input.tpack.technology],
      ].flatMap(([label, value]) => (value.trim() ? [] : [label]));
      return { text: `Alasan keputusan belum ditulis: ${parts.join(", ")}.`, members: [] };
    }
    case "AI_NOTE_INCOMPLETE":
      return { text: "Catatan penggunaan AI belum ada atau belum lengkap.", members: [] };
    case "PRODUCT_FILE_MISSING":
      return { text: "Berkas draf atau produk belum diunggah.", members: [] };
    case "NO_ACTIVE_MEMBER":
      return { text: "Tim belum memiliki anggota aktif.", members: [] };
    case "SELF_ASSESSMENT_MISSING":
      return { text: "Penilaian diri belum lengkap", members: blocker.memberIds.map(nameOf) };
    case "PEER_ASSESSMENT_MISSING":
      return { text: "Penilaian sejawat belum lengkap", members: blocker.memberIds.map(nameOf) };
  }
}
