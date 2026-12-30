import { z } from "zod";
import { evaluateTeacherValidation, VALIDATION_ASPECT_COUNT, type ValidationResult } from "@/lib/pedagogy-rules";
import { AccessError } from "@/server/access";
import type { Db } from "@/server/db";
import { refreshWorkStatus } from "@/server/work-status";
import { findActiveInvite } from "./sheet";

export const MAX_SUGGESTION = 2000;

export const validationInputSchema = z.object({
  scores: z
    .array(
      z.object({
        aspectId: z.string().min(1).max(100),
        score: z.number().int().min(1).max(4),
        suggestion: z.string().trim().max(MAX_SUGGESTION).default(""),
      }),
    )
    .max(VALIDATION_ASPECT_COUNT),
  hasHazard: z.boolean(),
  hazardNote: z.string().trim().max(MAX_SUGGESTION).default(""),
});
export type ValidationInput = z.input<typeof validationInputSchema>;

export const LINK_CLOSED = "Tautan ini sudah tidak dapat dipakai. Mintalah tautan baru kepada dosen yang mengundang Anda.";

/**
 * Menyimpan satu validasi untuk satu undangan. Skor, daftar revisi, status
 * produk, dan notifikasi ditulis bersama atau tidak sama sekali.
 */
export async function submitValidation(
  db: Db,
  token: string,
  raw: ValidationInput,
  now = new Date(),
): Promise<ValidationResult> {
  const input = validationInputSchema.parse(raw);
  if (input.hasHazard && input.hazardNote === "") {
    throw new AccessError(422, "Jelaskan bagian materi yang membahayakan siswa agar tim dapat memperbaikinya.");
  }

  return db.$transaction(async (tx) => {
    const found = await findActiveInvite(tx, token, now);
    if (!found) throw new AccessError(404, LINK_CLOSED);
    // Produk dikunci sebelum undangan, urutan yang sama dengan penghapusan
    // berantai, supaya kiriman ganda bergiliran dan tidak saling mengunci.
    await tx.$executeRaw`SELECT 1 FROM "TeamStageWork" WHERE id = ${found.workId} FOR UPDATE`;
    await tx.$executeRaw`SELECT 1 FROM "TeacherInvite" WHERE id = ${found.id} FOR UPDATE`;
    const invite = await findActiveInvite(tx, token, now);
    if (!invite) throw new AccessError(404, LINK_CLOSED);
    if (await tx.productValidation.findUnique({ where: { inviteId: invite.id }, select: { id: true } })) {
      throw new AccessError(409, "Validasi untuk undangan ini sudah terkirim.");
    }

    const aspects = await tx.validationAspect.findMany({ orderBy: { order: "asc" } });
    const given = new Map(input.scores.map((row) => [row.aspectId, row]));
    const missing = aspects.filter((aspect) => !given.has(aspect.id));
    if (missing.length > 0) {
      throw new AccessError(422, `Aspek yang belum dinilai: ${missing.map((aspect) => aspect.name).join(", ")}.`);
    }
    if (input.scores.length !== aspects.length) throw new AccessError(422, "Daftar aspek tidak sesuai rubrik.");
    const rows = aspects.map((aspect) => ({ aspect, ...given.get(aspect.id)! }));

    const result = evaluateTeacherValidation(
      rows.map((row) => row.score),
      input.hasHazard,
    );
    await tx.productValidation.create({
      data: {
        workId: invite.workId,
        kind: "PARTNER_TEACHER",
        inviteId: invite.id,
        percent: result.percent,
        category: result.category,
        hasHazard: input.hasHazard,
        hazardNote: input.hasHazard ? input.hazardNote : null,
        submittedAt: now,
        scores: {
          create: rows.map((row) => ({ aspectId: row.aspect.id, score: row.score, suggestion: row.suggestion || null })),
        },
      },
    });

    const feedback = rows.filter((row) => row.suggestion).map((row) => `${row.aspect.name}: ${row.suggestion}`);
    if (input.hasHazard) feedback.unshift(`Kesalahan materi yang membahayakan siswa: ${input.hazardNote}`);
    if (feedback.length > 0) {
      await tx.revisionEntry.createMany({
        data: feedback.map((text) => ({ workId: invite.workId, source: "PARTNER_TEACHER" as const, feedback: text })),
      });
    }

    await refreshWorkStatus(tx, invite.workId, null);

    const { team } = await tx.teamStageWork.findUniqueOrThrow({
      where: { id: invite.workId },
      select: {
        team: {
          select: {
            name: true,
            members: { where: { leftAt: null }, select: { userId: true } },
            class: { select: { id: true, lecturers: { select: { userId: true } } } },
          },
        },
      },
    });
    const title = result.vetoed ? `${team.name}: Wajib Revisi Darurat` : `${team.name}: validasi Guru Mitra masuk`;
    const body = result.vetoed
      ? `${invite.teacherName} menemukan kesalahan materi yang membahayakan siswa. Produk wajib diperbaiki sebelum dipakai.`
      : `${invite.teacherName} memberi ${result.total} dari 28. Kategori: ${result.label}.`;
    await tx.notification.createMany({
      data: [
        ...team.members.map((member) => ({ userId: member.userId, title, body, href: "/mahasiswa/tim" })),
        ...team.class.lecturers.map((lecturer) => ({
          userId: lecturer.userId,
          title,
          body,
          href: `/dosen/${team.class.id}/evaluasi/${invite.workId}`,
        })),
      ],
    });
    return result;
  });
}
