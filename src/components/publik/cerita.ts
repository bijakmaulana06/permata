import { z } from "zod";
import { MiB } from "@/lib/upload-plan";

/** Aturan formulir cerita. Sama di browser dan server; keputusan akhir di server. */
export const STORY_ROLES = ["Dosen", "Mahasiswa calon guru", "Guru SD", "Pengelola program studi", "Lainnya"] as const;
export const MAX_ATTACHMENT_BYTES = 10 * MiB;
export const ATTACHMENT_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const STORY_BODY = { min: 80, max: 4000 };

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min <= 2 ? `${label} perlu diisi.` : `${label} perlu sedikitnya ${min} karakter.`)
    .max(max, `${label} paling banyak ${max} karakter.`);

export const attachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  contentType: z.enum(ATTACHMENT_TYPES, "Lampiran harus berupa JPG, PNG, WebP, atau PDF."),
  sizeBytes: z.number().int().positive("Berkas lampiran kosong.").max(MAX_ATTACHMENT_BYTES, "Lampiran paling besar 10 MB."),
});

export const storySchema = z.object({
  name: text("Nama", 2, 120),
  institution: text("Institusi atau sekolah", 2, 160),
  email: z.string().trim().max(200).pipe(z.email("Tulis alamat email yang lengkap, misalnya nama@kampus.ac.id.")),
  role: z.enum(STORY_ROLES, "Pilih peran Anda."),
  context: text("Fase atau konteks", 2, 200),
  body: text("Cerita", STORY_BODY.min, STORY_BODY.max),
  attachment: attachmentSchema.optional(),
});

export type StoryInput = z.infer<typeof storySchema>;
export type StoryField = keyof StoryInput;

/** Satu pesan per kolom, untuk ditampilkan di bawah kolomnya. */
export function fieldErrors(error: z.ZodError): Partial<Record<StoryField, string>> {
  const errors: Partial<Record<StoryField, string>> = {};
  for (const issue of error.issues) errors[issue.path[0] as StoryField] ??= issue.message;
  return errors;
}
