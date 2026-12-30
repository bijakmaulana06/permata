import type { FeasibilityCategory } from "@/lib/pedagogy-rules";
import { AccessError } from "@/server/access";
import type { Db, Tx } from "@/server/db";
import { DEMO_TEACHER_TOKEN, hashToken } from "@/server/seed/demo";
import type { Storage } from "@/server/storage";
import { fileUrl } from "@/server/uploads";

export interface SheetFile {
  id: string;
  name: string;
  sizeBytes: number;
  isImage: boolean;
}

export interface Receipt {
  submittedAt: Date;
  total: number;
  percent: number;
  category: FeasibilityCategory;
  hazardNote: string | null;
  scores: { name: string; score: number; suggestion: string | null }[];
}

export interface ValidationSheet {
  inviteId: string;
  isDemo: boolean;
  teacherName: string;
  expiresAt: Date;
  teamName: string;
  productTitle: string;
  productBrief: string | null;
  targetGrade: string | null;
  partnerSchool: string | null;
  stage: { number: number; name: string };
  tpack: { content: string; pedagogy: string; technology: string };
  aiNotes: { id: string; tool: string; assistedPart: string; verification: string }[];
  files: SheetFile[];
  externalUrl: string | null;
  aspects: { id: string; name: string; description: string }[];
  receipt: Receipt | null;
}

/** Hanya http(s) yang boleh menjadi tautan. Skema lain, misalnya `javascript:`, dibuang. */
export function safeExternalUrl(value: string | null): string | null {
  if (!value || !URL.canParse(value)) return null;
  const url = new URL(value);
  return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
}

/**
 * Undangan yang masih berlaku, atau null. Tautan salah, kedaluwarsa, dan dicabut
 * sengaja tidak dibedakan.
 */
export async function findActiveInvite(db: Db | Tx, token: string, now = new Date()) {
  if (token.length < 8 || token.length > 200) return null;
  const invite = await db.teacherInvite.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      workId: true,
      teacherName: true,
      expiresAt: true,
      revokedAt: true,
      work: { select: { team: { select: { class: { select: { isDemoSandbox: true } } } } } },
    },
  });
  if (!invite || invite.revokedAt || invite.expiresAt <= now) return null;
  const isDemo = invite.work.team.class.isDemoSandbox;
  // Token demo bersifat publik, jadi tidak boleh membuka produk kelas nyata.
  if (token === DEMO_TEACHER_TOKEN && !isDemo) return null;
  return { id: invite.id, workId: invite.workId, teacherName: invite.teacherName, expiresAt: invite.expiresAt, isDemo };
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const MAX_PREVIEW_BYTES = 15 * 1024 * 1024;

/** Lembar validasi tanpa data pribadi mahasiswa selain nama tim. */
export async function getValidationSheet(db: Db, token: string, now = new Date()): Promise<ValidationSheet | null> {
  const invite = await findActiveInvite(db, token, now);
  if (!invite) return null;

  const [work, aspects, validation] = await Promise.all([
    db.teamStageWork.findUnique({
      where: { id: invite.workId },
      select: {
        tpackContent: true,
        tpackPedagogy: true,
        tpackTechnology: true,
        externalUrl: true,
        team: {
          select: { name: true, productTitle: true, productBrief: true, targetGrade: true, partnerSchool: true },
        },
        stage: { select: { number: true, name: true } },
        aiNotes: {
          orderBy: { createdAt: "asc" },
          select: { id: true, tool: true, assistedPart: true, verification: true },
        },
        files: {
          where: { status: "READY" },
          orderBy: { createdAt: "desc" },
          select: { id: true, fileName: true, sizeBytes: true, contentType: true },
        },
      },
    }),
    db.validationAspect.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true, description: true } }),
    db.productValidation.findUnique({
      where: { inviteId: invite.id },
      include: { scores: { include: { aspect: true }, orderBy: { aspect: { order: "asc" } } } },
    }),
  ]);
  if (!work) return null;

  return {
    inviteId: invite.id,
    isDemo: invite.isDemo,
    teacherName: invite.teacherName,
    expiresAt: invite.expiresAt,
    teamName: work.team.name,
    productTitle: work.team.productTitle ?? `Produk ${work.team.name}`,
    productBrief: work.team.productBrief,
    targetGrade: work.team.targetGrade,
    partnerSchool: work.team.partnerSchool,
    stage: work.stage,
    tpack: { content: work.tpackContent, pedagogy: work.tpackPedagogy, technology: work.tpackTechnology },
    aiNotes: work.aiNotes,
    files: work.files.map((file) => ({
      id: file.id,
      name: file.fileName,
      sizeBytes: file.sizeBytes,
      isImage: IMAGE_TYPES.has(file.contentType) && file.sizeBytes <= MAX_PREVIEW_BYTES,
    })),
    externalUrl: safeExternalUrl(work.externalUrl),
    aspects,
    receipt: validation && {
      submittedAt: validation.submittedAt,
      total: validation.scores.reduce((sum, row) => sum + row.score, 0),
      percent: Number(validation.percent),
      category: validation.category,
      hazardNote: validation.hasHazard ? (validation.hazardNote ?? "") : null,
      scores: validation.scores.map((row) => ({ name: row.aspect.name, score: row.score, suggestion: row.suggestion })),
    },
  };
}

/** URL unduhan sementara, hanya untuk berkas produk milik undangan ini. */
export async function getInviteFileUrl(
  db: Db,
  storage: () => Storage | Promise<Storage>,
  token: string,
  fileId: string,
  now = new Date(),
): Promise<string> {
  const invite = await findActiveInvite(db, token, now);
  const file =
    invite && (await db.workFile.findFirst({ where: { id: fileId, workId: invite.workId, status: "READY" } }));
  if (!file) throw new AccessError(404, "Berkas tidak ditemukan. Muat ulang halaman ini, lalu coba lagi.");
  return fileUrl(storage, file);
}
