import { randomUUID } from "node:crypto";
import { z } from "zod";
import { MAX_PRODUCT_BYTES, missingParts, PART_SIZE, partCount, partLength, safeObjectName } from "@/lib/upload-plan";
import { AccessError, getWorkAccess, type CurrentUser } from "./access";
import type { Db } from "./db";
import { lockWork } from "./student/team-access";
import type { Storage } from "./storage";

const DEMO_FILE_PREFIX = "demo/";
const DEMO_FILE_PATH = "/contoh/lkpd-contoh.pdf";
const DEMO_FILE_NAME = "LKPD contoh.pdf";
const DEMO_FILE_BYTES = 27881;

const MAX_PENDING_PER_WORK = 5;

export const startUploadSchema = z.object({
  workId: z.string().min(1),
  fileName: z.string().trim().min(1).max(200),
  contentType: z
    .string()
    .regex(/^[\w.+-]+\/[\w.+-]+$/)
    .max(120)
    .catch("application/octet-stream"),
  sizeBytes: z.number().int().positive().max(MAX_PRODUCT_BYTES),
});
export const signPartsSchema = z.object({
  partNumbers: z.array(z.number().int().positive()).min(1).max(partCount(MAX_PRODUCT_BYTES)),
});

export interface UploadContext {
  db: Db;
  storage: Storage;
  user: CurrentUser;
}

async function requireEditable({ db, user }: Pick<UploadContext, "db" | "user">, workId: string) {
  return db.$transaction((tx) => lockWork(tx, user, workId, { editable: true }));
}

async function requirePending(context: UploadContext, fileId: string) {
  const file = await context.db.workFile.findUnique({ where: { id: fileId } });
  if (!file) throw new AccessError(404, "Unggahan tidak ditemukan.");
  await requireEditable(context, file.workId);
  if (file.status !== "UPLOADING" || !file.uploadId) throw new AccessError(409, "Unggahan ini sudah selesai.");
  return { ...file, uploadId: file.uploadId };
}

export async function startUpload(context: UploadContext, input: z.infer<typeof startUploadSchema>) {
  const { db, storage, user } = context;
  // Akun demo dapat dibuka siapa pun, jadi tidak pernah menulis ke penyimpanan.
  if (user.isDemoSandbox) {
    throw new AccessError(403, "Mode Demo tidak menerima berkas dari perangkat. Gunakan berkas contoh.");
  }
  const work = await requireEditable(context, input.workId);
  const pending = await db.workFile.count({ where: { workId: work.id, status: "UPLOADING" } });
  if (pending >= MAX_PENDING_PER_WORK) {
    throw new AccessError(409, "Masih ada unggahan yang belum selesai. Lanjutkan atau batalkan dulu.");
  }

  const objectKey = `tim/${work.teamId}/${work.id}/${randomUUID()}/${safeObjectName(input.fileName)}`;
  const uploadId = await storage.start(objectKey, input.contentType);
  const file = await db.workFile.create({
    data: {
      workId: work.id,
      uploaderId: user.id,
      objectKey,
      uploadId,
      fileName: input.fileName,
      contentType: input.contentType,
      sizeBytes: input.sizeBytes,
      partSize: PART_SIZE,
    },
  });
  return { id: file.id, partSize: PART_SIZE, partCount: partCount(input.sizeBytes) };
}

/** Pengganti unggahan di Mode Demo: berkas contoh statis, tanpa penyimpanan. */
export async function attachDemoFile(db: Db, user: CurrentUser, workId: string) {
  if (!user.isDemoSandbox) throw new AccessError(403, "Berkas contoh hanya tersedia di Mode Demo.");
  await db.$transaction(async (tx) => {
    const work = await lockWork(tx, user, workId, { editable: true });
    const objectKey = `${DEMO_FILE_PREFIX}${work.id}`;
    if (await tx.workFile.findUnique({ where: { objectKey } })) {
      throw new AccessError(409, "Berkas contoh sudah terpasang.");
    }
    await tx.workFile.create({
      data: {
        workId: work.id,
        uploaderId: user.id,
        objectKey,
        fileName: DEMO_FILE_NAME,
        contentType: "application/pdf",
        sizeBytes: DEMO_FILE_BYTES,
        partSize: PART_SIZE,
        status: "READY",
        completedAt: new Date(),
      },
    });
    await tx.workEditLog.create({
      data: { workId: work.id, userId: user.id, field: "Berkas produk", after: DEMO_FILE_NAME },
    });
  });
}

/** Alamat unduh. Berkas contoh demo dilayani dari `public/`, selebihnya dari R2. */
export async function fileUrl(storage: () => Storage | Promise<Storage>, file: { objectKey: string; fileName: string }) {
  if (file.objectKey.startsWith(DEMO_FILE_PREFIX)) return DEMO_FILE_PATH;
  return (await storage()).signDownload(file.objectKey, file.fileName);
}

export async function signParts(context: UploadContext, fileId: string, partNumbers: readonly number[]) {
  const file = await requirePending(context, fileId);
  const total = partCount(file.sizeBytes, file.partSize);
  if (partNumbers.some((n) => n > total)) throw new AccessError(422, "Nomor bagian berada di luar berkas.");
  return {
    parts: await Promise.all(
      [...new Set(partNumbers)].map(async (partNumber) => {
        const length = partLength(partNumber, file.sizeBytes, file.partSize);
        return {
          partNumber,
          length,
          url: await context.storage.signPart(file.objectKey, file.uploadId, partNumber, length),
        };
      }),
    ),
  };
}

/** Dipakai tombol Lanjutkan: menyebut bagian yang masih perlu dikirim. */
export async function getUploadState(context: UploadContext, fileId: string) {
  const file = await requirePending(context, fileId);
  const uploaded = await context.storage.listParts(file.objectKey, file.uploadId);
  return {
    id: file.id,
    fileName: file.fileName,
    sizeBytes: file.sizeBytes,
    partSize: file.partSize,
    missingParts: missingParts(uploaded, file.sizeBytes, file.partSize),
  };
}

export async function completeUpload(context: UploadContext, fileId: string) {
  const { db, storage, user } = context;
  const file = await requirePending(context, fileId);

  // Daftar bagian diambil dari R2, bukan dari pengakuan browser. Objek yang sudah
  // ada berarti permintaan sebelumnya terputus setelah penggabungan berhasil.
  let size = await storage.size(file.objectKey);
  if (size === null) {
    const parts = await storage.listParts(file.objectKey, file.uploadId);
    const missing = missingParts(parts, file.sizeBytes, file.partSize);
    if (missing.length > 0) throw new AccessError(409, `Masih ada ${missing.length} bagian yang belum terunggah.`);
    await storage.complete(file.objectKey, file.uploadId, parts);
    size = await storage.size(file.objectKey);
  }
  if (size !== file.sizeBytes) {
    await storage.remove(file.objectKey);
    await db.workFile.delete({ where: { id: file.id } });
    throw new AccessError(422, "Ukuran berkas tidak sesuai. Unggah ulang berkas ini.");
  }

  await db.$transaction(async (tx) => {
    // Diperiksa ulang dengan kunci: tim bisa saja menekan Kirim Tahap saat berkas digabung.
    await lockWork(tx, user, file.workId, { editable: true });
    await tx.workFile.update({
      where: { id: file.id },
      data: { status: "READY", uploadId: null, completedAt: new Date() },
    });
    await tx.workEditLog.create({
      data: { workId: file.workId, userId: user.id, field: "Berkas produk", after: file.fileName },
    });
  });
  return { id: file.id, fileName: file.fileName, status: "READY" as const };
}

export async function cancelUpload(context: UploadContext, fileId: string) {
  const file = await requirePending(context, fileId);
  await context.storage.abort(file.objectKey, file.uploadId);
  await context.db.workFile.delete({ where: { id: file.id } });
  return { id: file.id, status: "CANCELLED" as const };
}

/** Tim penelaah boleh membuka berkas tim yang dipasangkan dengannya pada tahap yang sama. */
async function isPairedReviewer(db: Db, user: CurrentUser, workId: string) {
  const work = await db.teamStageWork.findUnique({ where: { id: workId } });
  if (!work) return false;
  const pairs = await db.peerReviewPair.count({
    where: {
      stageId: work.stageId,
      targetTeamId: work.teamId,
      stage: { class: { isDemoSandbox: user.isDemoSandbox } },
      reviewerTeam: { members: { some: { userId: user.id, leftAt: null } } },
    },
  });
  return pairs > 0;
}

export async function getDownloadUrl(db: Db, storage: () => Storage | Promise<Storage>, user: CurrentUser, fileId: string) {
  const file = await db.workFile.findUnique({ where: { id: fileId } });
  if (!file || file.status !== "READY") throw new AccessError(404, "Berkas tidak ditemukan.");
  if (!(await isPairedReviewer(db, user, file.workId))) await getWorkAccess(db, user, file.workId);
  return fileUrl(storage, file);
}
