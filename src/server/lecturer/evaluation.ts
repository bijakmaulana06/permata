import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  classMastery,
  evaluateStageGate,
  evaluateTeacherValidation,
  STAGE_INDICATOR_COUNT,
  VALIDATION_ASPECT_COUNT,
  type StageGateResult,
  type WorkStatus,
} from "@/lib/pedagogy-rules";
import { AccessError, getWorkAccess, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import type { SendMail } from "@/server/mail";
import { hashToken } from "@/server/seed/demo";
import { refreshWorkStatus } from "@/server/work-status";
import { formatWibShort } from "./format";
import { getEditableClass, idSchema, listActiveStudents, notify, scoreSchema } from "./scope";

const DAY = 86_400_000;
const MAX_ACTIVE_INVITES = 10;
const TOKEN_BYTES = 32;

/** Ruang tim yang boleh dinilai pengguna ini, dan benar berada di kelas yang dibuka. */
async function getStaffWork(db: Db, user: CurrentUser, classId: string, workId: string) {
  const { work, access } = await getWorkAccess(db, user, workId);
  if (access !== "STAFF" || work.team.classId !== classId) {
    throw new AccessError(404, "Ruang kerja tim tidak ditemukan.");
  }
  return work;
}

async function lockWork(tx: Tx, workId: string) {
  await tx.$executeRaw`SELECT 1 FROM "TeamStageWork" WHERE id = ${workId} FOR UPDATE`;
  return tx.teamStageWork.findUniqueOrThrow({
    where: { id: workId },
    include: {
      stage: { select: { number: true, name: true } },
      team: { select: { name: true, members: { where: { leftAt: null }, select: { userId: true } } } },
      evaluations: { orderBy: { round: "desc" }, take: 1 },
    },
  });
}
type LockedWork = Awaited<ReturnType<typeof lockWork>>;
const memberIds = (work: LockedWork) => work.team.members.map((member) => member.userId);
const teamHref = (work: LockedWork) => `/mahasiswa/tim?tahap=${work.stage.number}`;

const countOpenHazards = (db: Db | Tx, workId: string) =>
  db.productValidation.count({ where: { workId, hasHazard: true, hazardResolvedAt: null } });

export async function getStageBoard(db: Db, user: CurrentUser, classId: string, stageNumber?: number) {
  const classroom = await getStaffClass(db, user, classId);
  const [stages, teams, students] = await Promise.all([
    db.stage.findMany({ where: { classId }, orderBy: { number: "asc" } }),
    db.team.findMany({
      where: { classId, members: { some: { leftAt: null } } },
      orderBy: { number: "asc" },
      include: {
        members: { where: { leftAt: null }, include: { user: { select: { name: true } } } },
        works: {
          include: {
            evaluations: { orderBy: { round: "desc" }, take: 1 },
            validations: { where: { hasHazard: true, hazardResolvedAt: null }, select: { id: true } },
          },
        },
      },
    }),
    listActiveStudents(db, classId),
  ]);
  const hasWork = (stageId: string, status?: WorkStatus) =>
    teams.some((team) => team.works.some((work) => work.stageId === stageId && (!status || work.status === status)));
  const stage =
    stages.find((row) => row.number === stageNumber) ??
    stages.find((row) => hasWork(row.id, "SUBMITTED")) ??
    stages.findLast((row) => hasWork(row.id)) ??
    stages[0];
  if (!stage) throw new AccessError(404, "Kelas ini belum memiliki tahap.");
  const metSkills = await db.skillStageResult.groupBy({
    by: ["studentId"],
    where: { stageId: stage.id, metTarget: true, studentId: { in: students.map((student) => student.id) } },
    _count: true,
  });
  const skillCount = await db.skill.count();

  const rows = teams.map((team) => {
    const work = team.works.find((item) => item.stageId === stage.id);
    const evaluation = work?.evaluations[0];
    return {
      id: team.id,
      name: team.name,
      productTitle: team.productTitle,
      members: team.members.map((member) => member.user.name ?? "Tanpa nama"),
      work: work
        ? {
            id: work.id,
            status: work.status,
            submittedAt: work.submittedAt,
            hazard: work.validations.length > 0,
            evaluation: evaluation
              ? { percent: evaluation.percent, passed: evaluation.passed, hasScoreOne: evaluation.hasScoreOne, round: evaluation.round }
              : null,
          }
        : null,
    };
  });
  return {
    classroom,
    stages: stages.map(({ number, name, id }) => ({
      number,
      name,
      waiting: teams.filter((team) => team.works.some((w) => w.stageId === id && w.status === "SUBMITTED")).length,
    })),
    stage: { id: stage.id, number: stage.number, name: stage.name, target: Number(stage.target), requirement: stage.requirement },
    teams: rows,
    teamsPassed: rows.filter((row) => row.work?.status === "PASSED").length,
    /** Mahasiswa yang memenuhi target pada keempat keterampilan. */
    studentMastery: classMastery(metSkills.filter((row) => row._count === skillCount).length, students.length),
  };
}

export async function getWorkReview(db: Db, user: CurrentUser, classId: string, workId: string, now = new Date()) {
  await getStaffWork(db, user, classId, workId);
  const work = await db.teamStageWork.findUniqueOrThrow({
    where: { id: workId },
    include: {
      team: {
        include: {
          class: { select: { name: true, archivedAt: true } },
          members: { where: { leftAt: null }, include: { user: { select: { name: true } } } },
          reviewsReceived: {
            include: {
              reviewerTeam: { select: { name: true } },
              reviews: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
            },
          },
        },
      },
      stage: true,
      submittedBy: { select: { name: true } },
      aiNotes: { orderBy: { createdAt: "asc" } },
      files: { where: { status: "READY" }, orderBy: { completedAt: "desc" }, include: { uploader: { select: { name: true } } } },
      edits: { orderBy: { createdAt: "desc" }, take: 60, include: { user: { select: { name: true } } } },
      revisions: { orderBy: { createdAt: "desc" } },
      evaluations: { orderBy: { round: "desc" }, include: { scores: true, evaluator: { select: { name: true } } } },
      invites: { orderBy: { createdAt: "desc" }, include: { validation: { select: { id: true } } } },
      validations: {
        orderBy: { submittedAt: "desc" },
        include: { scores: true, invite: { select: { teacherName: true, school: true } }, lecturer: { select: { name: true } } },
      },
    },
  });
  const [indicators, aspects] = await Promise.all([
    db.stageIndicator.findMany({ where: { stageNumber: work.stage.number }, orderBy: { order: "asc" } }),
    db.validationAspect.findMany({ orderBy: { order: "asc" } }),
  ]);
  const latest = work.evaluations[0];
  const review = work.team.reviewsReceived.find((pair) => pair.stageId === work.stageId);
  const nameOf = (person: { name: string | null } | null) => person?.name ?? "Tanpa nama";

  return {
    id: work.id,
    status: work.status,
    submittedAt: work.submittedAt,
    submittedBy: work.submittedBy && nameOf(work.submittedBy),
    tpack: { content: work.tpackContent, pedagogy: work.tpackPedagogy, technology: work.tpackTechnology },
    externalUrl: work.externalUrl,
    team: {
      id: work.team.id,
      name: work.team.name,
      productTitle: work.team.productTitle,
      productBrief: work.team.productBrief,
      targetGrade: work.team.targetGrade,
      partnerSchool: work.team.partnerSchool,
      members: work.team.members.map((member) => ({ name: nameOf(member.user), duty: member.duty })),
    },
    stage: { id: work.stage.id, number: work.stage.number, name: work.stage.name, deliverable: work.stage.deliverable },
    isArchived: work.team.class.archivedAt !== null,
    aiNotes: work.aiNotes.map(({ id, tool, assistedPart, verification }) => ({ id, tool, assistedPart, verification })),
    files: work.files.map((file) => ({
      id: file.id,
      name: file.fileName,
      sizeBytes: file.sizeBytes,
      completedAt: file.completedAt,
      uploader: nameOf(file.uploader),
    })),
    edits: work.edits.map((edit) => ({
      id: edit.id,
      at: edit.createdAt,
      by: edit.user ? nameOf(edit.user) : "Akun terhapus",
      field: edit.field,
      before: edit.before,
      after: edit.after,
    })),
    revisions: work.revisions.map(({ id, source, feedback, decision, reason, createdAt }) => ({
      id,
      source,
      feedback,
      decision,
      reason,
      createdAt,
    })),
    peerReview: review
      ? {
          team: review.reviewerTeam.name,
          reviews: review.reviews.map(({ id, author, praise, suggestion }) => ({
            id,
            author: nameOf(author),
            praise,
            suggestion,
          })),
        }
      : null,
    indicators: indicators.map((indicator) => ({
      id: indicator.id,
      name: indicator.name,
      evidence: indicator.evidence,
      criterion: indicator.criterion,
      assessor: indicator.assessor,
      score: latest?.scores.find((score) => score.indicatorId === indicator.id)?.score ?? null,
    })),
    evaluations: work.evaluations.map((evaluation) => ({
      round: evaluation.round,
      percent: evaluation.percent,
      passed: evaluation.passed,
      hasScoreOne: evaluation.hasScoreOne,
      note: evaluation.note,
      decidedAt: evaluation.decidedAt,
      evaluator: nameOf(evaluation.evaluator),
      scores: indicators.map((i) => evaluation.scores.find((score) => score.indicatorId === i.id)?.score ?? null),
    })),
    aspects: aspects.map(({ id, name, description }) => ({ id, name, description })),
    validations: work.validations.map((validation) => ({
      id: validation.id,
      kind: validation.kind,
      by:
        validation.kind === "LECTURER"
          ? nameOf(validation.lecturer)
          : [validation.invite?.teacherName ?? "Guru Mitra", validation.invite?.school].filter(Boolean).join(", "),
      percent: Number(validation.percent),
      category: validation.category,
      submittedAt: validation.submittedAt,
      hasHazard: validation.hasHazard,
      hazardNote: validation.hazardNote,
      hazardResolvedAt: validation.hazardResolvedAt,
      scores: aspects.map((aspect) => {
        const row = validation.scores.find((score) => score.aspectId === aspect.id);
        return { score: row?.score ?? null, suggestion: row?.suggestion ?? null };
      }),
    })),
    // Hash token tidak pernah dikirim ke layar.
    invites: work.invites.map((invite) => ({
      id: invite.id,
      teacherName: invite.teacherName,
      school: invite.school,
      email: invite.email,
      createdAt: invite.createdAt,
      expiresAt: invite.expiresAt,
      state: invite.validation
        ? ("USED" as const)
        : invite.revokedAt
          ? ("REVOKED" as const)
          : invite.expiresAt <= now
            ? ("EXPIRED" as const)
            : ("ACTIVE" as const),
    })),
  };
}
export type WorkReview = Awaited<ReturnType<typeof getWorkReview>>;

export const evaluateSchema = z.object({
  workId: idSchema,
  scores: z.array(z.object({ indicatorId: idSchema, score: scoreSchema })).length(STAGE_INDICATOR_COUNT),
  note: z.string().trim().max(3000),
});

/** Keputusan gerbang tahap. Setiap keputusan menjadi putaran baru. */
export async function evaluateWork(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof evaluateSchema>,
  now = new Date(),
): Promise<StageGateResult & { status: WorkStatus }> {
  await getEditableClass(db, user, classId);
  await getStaffWork(db, user, classId, input.workId);
  return db.$transaction(async (tx) => {
    const work = await lockWork(tx, input.workId);
    if (work.status !== "SUBMITTED") {
      throw new AccessError(409, "Hanya produk yang sudah dikirim tim yang dapat dinilai. Muat ulang untuk melihat status terbaru.");
    }
    if ((await countOpenHazards(tx, work.id)) > 0) {
      throw new AccessError(409, "Masih ada laporan bahaya bagi siswa. Tuntaskan laporan itu sebelum menilai tahap.");
    }
    const indicators = await tx.stageIndicator.findMany({
      where: { stageNumber: work.stage.number },
      orderBy: { order: "asc" },
    });
    const scores = indicators.map((i) => input.scores.find((row) => row.indicatorId === i.id)?.score);
    if (scores.length !== STAGE_INDICATOR_COUNT || scores.some((score) => score === undefined)) {
      throw new AccessError(422, "Isi kelima indikator tahap ini.");
    }
    const gate = evaluateStageGate(scores as number[]);
    if (!gate.passed && input.note.length < 5) {
      throw new AccessError(422, "Tim ini belum boleh lanjut. Tulis catatan perbaikan supaya mereka tahu langkahnya.");
    }
    await tx.stageEvaluation.create({
      data: {
        workId: work.id,
        round: (work.evaluations[0]?.round ?? 0) + 1,
        evaluatorId: user.id,
        percent: gate.percent,
        hasScoreOne: gate.hasScoreOne,
        passed: gate.passed,
        note: input.note || null,
        decidedAt: now,
        scores: { create: input.scores },
      },
    });
    if (!gate.passed) {
      await tx.revisionEntry.create({ data: { workId: work.id, source: "LECTURER", feedback: input.note } });
    }
    const status = await refreshWorkStatus(tx, work.id, gate.passed);
    await notify(tx, memberIds(work), {
      title: gate.passed
        ? `Tahap ${work.stage.number} tercapai: ${gate.percent}%`
        : `Tahap ${work.stage.number} perlu perbaikan: ${gate.percent}%`,
      body: input.note || "Tim Anda boleh melanjutkan ke tahap berikutnya.",
      href: teamHref(work),
    });
    return { ...gate, status };
  });
}

export const revisionRequestSchema = z.object({
  workId: idSchema,
  feedback: z.string().trim().min(5).max(3000),
});

/** Membuka kembali produk yang terkunci tanpa menilai lima indikator. */
export async function requestRevision(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof revisionRequestSchema>,
) {
  await getEditableClass(db, user, classId);
  await getStaffWork(db, user, classId, input.workId);
  return db.$transaction(async (tx) => {
    const work = await lockWork(tx, input.workId);
    if (work.status !== "SUBMITTED" && work.status !== "PASSED") {
      throw new AccessError(409, "Produk ini masih terbuka bagi tim, jadi tidak perlu dibuka lagi.");
    }
    await tx.revisionEntry.create({ data: { workId: work.id, source: "LECTURER", feedback: input.feedback } });
    const status = await refreshWorkStatus(tx, work.id, false);
    await notify(tx, memberIds(work), {
      title: `Dosen meminta perbaikan Tahap ${work.stage.number}`,
      body: input.feedback,
      href: teamHref(work),
    });
    return status;
  });
}

export const lecturerValidationSchema = z.object({
  workId: idSchema,
  scores: z
    .array(z.object({ aspectId: idSchema, score: scoreSchema, suggestion: z.string().trim().max(1000) }))
    .length(VALIDATION_ASPECT_COUNT),
});

/** Validasi Dosen atas tujuh aspek. Penilaian ulang menambah baris baru; yang terbaru dibandingkan. */
export async function saveLecturerValidation(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof lecturerValidationSchema>,
) {
  await getEditableClass(db, user, classId);
  await getStaffWork(db, user, classId, input.workId);
  return db.$transaction(async (tx) => {
    const work = await lockWork(tx, input.workId);
    if (!work.submittedAt) throw new AccessError(409, "Tim belum pernah mengirim produk tahap ini.");
    const aspects = await tx.validationAspect.findMany({ select: { id: true } });
    if (new Set(input.scores.map((row) => row.aspectId)).size !== aspects.length || input.scores.some((row) => !aspects.some((a) => a.id === row.aspectId))) {
      throw new AccessError(422, "Isi ketujuh aspek validasi.");
    }
    const result = evaluateTeacherValidation(
      input.scores.map((row) => row.score),
      false,
    );
    await tx.productValidation.create({
      data: {
        workId: work.id,
        kind: "LECTURER",
        lecturerId: user.id,
        percent: result.percent,
        category: result.category,
        scores: {
          create: input.scores.map((row) => ({ ...row, suggestion: row.suggestion || null })),
        },
      },
    });
    return result;
  });
}

export const resolveHazardSchema = z.object({
  workId: idSchema,
  validationId: idSchema,
  note: z.string().trim().min(10).max(2000),
});

/**
 * Menutup laporan bahaya. Setelah laporan terakhir ditutup, status kembali ke
 * keputusan Dosen yang masih berlaku, atau menunggu penilaian bila belum ada.
 */
export async function resolveHazard(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof resolveHazardSchema>,
  now = new Date(),
): Promise<WorkStatus> {
  await getEditableClass(db, user, classId);
  await getStaffWork(db, user, classId, input.workId);
  return db.$transaction(async (tx) => {
    const work = await lockWork(tx, input.workId);
    const closed = await tx.productValidation.updateMany({
      where: { id: input.validationId, workId: work.id, hasHazard: true, hazardResolvedAt: null },
      data: { hazardResolvedAt: now },
    });
    if (closed.count === 0) throw new AccessError(409, "Laporan bahaya ini sudah dituntaskan.");
    await tx.revisionEntry.create({
      data: { workId: work.id, source: "LECTURER", feedback: `Laporan bahaya dinyatakan tuntas. ${input.note}` },
    });

    const decision = work.evaluations[0];
    let stagePassed: boolean | null = null;
    if (work.status === "EMERGENCY_REVISION" && (await countOpenHazards(tx, work.id)) === 0) {
      // Kiriman contoh di Mode Demo dapat bertanggal nanti; itu bukan kiriman ulang.
      const { submittedAt } = work;
      const isCurrent = decision && (!submittedAt || submittedAt > now || decision.decidedAt >= submittedAt);
      if (isCurrent) stagePassed = decision.passed;
      else {
        await tx.teamStageWork.update({
          where: { id: work.id },
          data: { status: work.submittedAt ? "SUBMITTED" : "DRAFT" },
        });
      }
    }
    const status = await refreshWorkStatus(tx, work.id, stagePassed);
    await notify(tx, memberIds(work), {
      title: `Laporan bahaya Tahap ${work.stage.number} dituntaskan`,
      body: input.note,
      href: teamHref(work),
    });
    return status;
  });
}

// ───────────────────────── Undangan Guru Mitra ─────────────────────────

export const teacherInviteSchema = z.object({
  workId: idSchema,
  teacherName: z.string().trim().min(2).max(120),
  school: z.string().trim().max(160),
  email: z.union([z.literal(""), z.string().trim().toLowerCase().pipe(z.email().max(254))]),
  days: z.number().int().min(1).max(60),
  sendEmail: z.boolean(),
});

/** Token hanya ada dalam nilai kembalian ini. Database menyimpan hash-nya saja. */
export async function createTeacherInvite(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof teacherInviteSchema>,
  options: { appUrl: string; sendMail: SendMail | null; now?: Date },
): Promise<{ url: string; expiresAt: Date; emailed: boolean; emailFailed: boolean }> {
  const { appUrl, sendMail, now = new Date() } = options;
  await getEditableClass(db, user, classId);
  await getStaffWork(db, user, classId, input.workId);
  if (input.sendEmail && !input.email) throw new AccessError(422, "Isi email guru untuk mengirim undangan.");

  const token = randomBytes(TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(now.getTime() + input.days * DAY);
  const work = await db.$transaction(async (tx) => {
    const locked = await lockWork(tx, input.workId);
    const active = await tx.teacherInvite.count({
      where: { workId: locked.id, revokedAt: null, expiresAt: { gt: now }, validation: null },
    });
    if (active >= MAX_ACTIVE_INVITES) {
      throw new AccessError(409, "Terlalu banyak undangan aktif. Cabut undangan yang tidak terpakai.");
    }
    await tx.teacherInvite.create({
      data: {
        workId: locked.id,
        tokenHash: hashToken(token),
        teacherName: input.teacherName,
        school: input.school || null,
        email: input.email || null,
        invitedById: user.id,
        expiresAt,
      },
    });
    return locked;
  });

  const url = new URL(`/validasi/${token}`, appUrl).toString();
  let emailed = false;
  const wantsMail = input.sendEmail && sendMail !== null && !user.isDemoSandbox;
  if (wantsMail) {
    try {
      await sendMail({
        to: input.email,
        subject: `Undangan validasi bahan ajar ${work.team.name}`,
        text: [
          `Yth. ${input.teacherName},`,
          "",
          `Mohon kesediaan Anda menilai bahan ajar ${work.team.name} pada tahap ${work.stage.name}. Anda tidak perlu membuat akun.`,
          "",
          url,
          "",
          `Tautan ini khusus untuk Anda dan berlaku sampai ${formatWibShort(expiresAt)} WIB.`,
        ].join("\n"),
      });
      emailed = true;
    } catch (error) {
      console.error("Undangan Guru Mitra gagal dikirim", error);
    }
  }
  return { url, expiresAt, emailed, emailFailed: wantsMail && !emailed };
}

export async function revokeTeacherInvite(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: { workId: string; inviteId: string },
  now = new Date(),
) {
  await getEditableClass(db, user, classId);
  await getStaffWork(db, user, classId, input.workId);
  const revoked = await db.teacherInvite.updateMany({
    where: { id: input.inviteId, workId: input.workId, revokedAt: null, validation: null },
    data: { revokedAt: now },
  });
  if (revoked.count === 0) throw new AccessError(409, "Undangan ini sudah dipakai atau sudah dicabut.");
}
