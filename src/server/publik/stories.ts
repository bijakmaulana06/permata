import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { MAX_ATTACHMENT_BYTES, storySchema } from "@/components/publik/cerita";
import { safeObjectName } from "@/lib/upload-plan";
import { AccessError } from "@/server/access";
import type { Db } from "@/server/db";
import type { Storage } from "@/server/storage";

const TICKET_TTL = 60 * 60 * 1000;

/** Cerita yang boleh dilihat umum. Email dan lampiran tidak ikut dikirim. */
export function listPublicStories(db: Db, take = 12) {
  return db.story.findMany({
    where: { status: "APPROVED", isDemoSandbox: false },
    orderBy: [{ moderatedAt: "desc" }, { createdAt: "desc" }],
    take,
    select: { id: true, name: true, institution: true, role: true, context: true, body: true },
  });
}
export type PublicStory = Awaited<ReturnType<typeof listPublicStories>>[number];

const ticketSchema = z.object({
  storyId: z.string(),
  key: z.string(),
  uploadId: z.string(),
  fileName: z.string(),
  sizeBytes: z.number().int().positive().max(MAX_ATTACHMENT_BYTES),
  expiresAt: z.number(),
});
type Ticket = z.infer<typeof ticketSchema>;

const sign = (payload: string, secret: string) => createHmac("sha256", `lampiran-cerita:${secret}`).update(payload).digest();

/** Tiket bertanda tangan menggantikan sesi, karena pengirim tidak punya akun. */
function issueTicket(ticket: Ticket, secret: string): string {
  const payload = Buffer.from(JSON.stringify(ticket)).toString("base64url");
  return `${payload}.${sign(payload, secret).toString("base64url")}`;
}

function readTicket(value: string, secret: string, now: number): Ticket {
  const invalid = new AccessError(403, "Izin unggah lampiran tidak sah atau sudah kedaluwarsa.");
  const [payload = "", signature = ""] = value.split(".");
  const given = Buffer.from(signature, "base64url");
  const expected = sign(payload, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw invalid;
  const ticket = ticketSchema.parse(JSON.parse(Buffer.from(payload, "base64url").toString()));
  if (ticket.expiresAt < now) throw invalid;
  return ticket;
}

export interface StoryGuards {
  /** Turnstile, atau selalu benar pada mode pengembangan. */
  verifyHuman: () => Promise<boolean>;
  isAllowed: () => Promise<boolean>;
  /** Null bila penyimpanan berkas belum diatur. */
  storage: Storage | null;
  secret: string;
}

export interface AttachmentUpload {
  url: string;
  ticket: string;
}

/**
 * Menyimpan cerita sebagai PENDING. Bila ada lampiran, jawaban memuat URL
 * bertanda tangan; lampiran baru tercatat setelah `completeStoryAttachment`.
 */
export async function submitStory(
  db: Db,
  input: unknown,
  guards: StoryGuards,
  now = Date.now(),
): Promise<{ id: string; upload: AttachmentUpload | null }> {
  const { attachment, ...story } = storySchema.parse(input);
  if (attachment && !guards.storage) throw new AccessError(409, "Lampiran belum dapat diterima. Kirim cerita tanpa lampiran.");
  if (!(await guards.isAllowed())) {
    throw new AccessError(409, "Terlalu banyak kiriman dari jaringan ini. Coba lagi dalam satu jam.");
  }
  if (!(await guards.verifyHuman())) {
    throw new AccessError(403, "Pemeriksaan keamanan belum berhasil. Ulangi pemeriksaan, lalu kirim kembali.");
  }

  const { id } = await db.story.create({ data: { ...story, status: "PENDING", isDemoSandbox: false } });
  if (!attachment || !guards.storage) return { id, upload: null };

  try {
    const key = `cerita/${id}/${randomUUID()}/${safeObjectName(attachment.fileName)}`;
    const uploadId = await guards.storage.start(key, attachment.contentType);
    const { fileName, sizeBytes } = attachment;
    return {
      id,
      upload: {
        url: await guards.storage.signPart(key, uploadId, 1, sizeBytes),
        ticket: issueTicket({ storyId: id, key, uploadId, fileName, sizeBytes, expiresAt: now + TICKET_TTL }, guards.secret),
      },
    };
  } catch (error) {
    // Tanpa ini pengirim melihat galat, mengulang, lalu ceritanya tersimpan dua kali.
    await db.story.delete({ where: { id } });
    throw error;
  }
}

export async function completeStoryAttachment(
  db: Db,
  input: { ticket: string },
  { storage, secret }: { storage: Storage; secret: string },
  now = Date.now(),
): Promise<void> {
  const ticket = readTicket(z.string().max(4000).parse(input.ticket), secret, now);
  const story = await db.story.findUnique({ where: { id: ticket.storyId } });
  if (!story || story.status !== "PENDING") throw new AccessError(409, "Cerita ini sudah diproses moderator.");
  if (story.attachmentKey === ticket.key) return;

  // Ukuran dibaca dari penyimpanan, bukan dari pengakuan browser.
  let size = await storage.size(ticket.key);
  if (size === null) {
    const parts = await storage.listParts(ticket.key, ticket.uploadId);
    if (parts.length !== 1) throw new AccessError(409, "Lampiran belum selesai terunggah. Coba unggah kembali.");
    await storage.complete(ticket.key, ticket.uploadId, parts);
    size = await storage.size(ticket.key);
  }
  if (size !== ticket.sizeBytes) {
    await storage.remove(ticket.key);
    throw new AccessError(422, "Ukuran lampiran tidak sesuai. Kirim berkas lain.");
  }
  await db.story.update({
    where: { id: ticket.storyId },
    data: { attachmentKey: ticket.key, attachmentName: ticket.fileName, attachmentSize: size },
  });
}
