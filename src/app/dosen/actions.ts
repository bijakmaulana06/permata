"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import type { z } from "zod";
import { FEASIBILITY_LABEL } from "@/lib/pedagogy-rules";
import { runAction, type ActionState } from "@/server/action";
import type { CurrentUser } from "@/server/access";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import * as classes from "@/server/lecturer/classes";
import * as evaluation from "@/server/lecturer/evaluation";
import { reopenPortfolio } from "@/server/lecturer/export";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import * as material from "@/server/lecturer/material";
import * as readiness from "@/server/lecturer/readiness-board";
import { idSchema } from "@/server/lecturer/scope";
import * as skills from "@/server/lecturer/skills";
import * as teams from "@/server/lecturer/teams";
import { getMailer } from "@/server/mail";
import { createRateLimiter } from "@/server/rate-limit";
import { runReminders } from "@/server/reminder-runner";
import { requireUser } from "@/server/session";

const staff = () => requireUser("LECTURER", "COORDINATOR_ADMIN");
/** Undangan ulang ke alamat yang sama paling banyak sekali per sepuluh menit. */
const allowResend = createRateLimiter("undangan", 1, 10 * 60_000);

/** Pola semua perubahan kelas: periksa pengguna dan masukan, tulis, lalu segarkan ruang dosen. */
function change<S extends z.ZodType>(
  classId: string,
  schema: S,
  input: z.input<S>,
  write: (user: CurrentUser, classId: string, input: z.output<S>) => Promise<string | void>,
): Promise<ActionState> {
  return runAction(async () => {
    const user = await staff();
    const message = await write(user, idSchema.parse(classId), schema.parse(input));
    revalidatePath("/dosen", "layout");
    return message;
  });
}

// ───────────────────────── Kelas ─────────────────────────

export async function createClass(_state: ActionState, form: FormData): Promise<ActionState> {
  let classId = "";
  const state = await runAction(async () => {
    const input = classes.createClassSchema.parse(Object.fromEntries(form));
    classId = (await classes.createClass(getDb(), await staff(), input)).id;
  });
  if (classId) redirect(`/dosen/${classId}/pengaturan`);
  return state;
}

export async function updateClass(classId: string, input: z.input<typeof classes.classDetailsSchema>) {
  return change(classId, classes.classDetailsSchema, input, async (user, id, data) => {
    await classes.updateClassDetails(getDb(), user, id, data);
    return "Data kelas tersimpan.";
  });
}

export async function renewJoinCode(classId: string) {
  return change(classId, idSchema, classId, async (user, id) => {
    await classes.renewJoinCode(getDb(), user, id);
    return "Kode baru aktif. Kode lama tidak berlaku lagi.";
  });
}

export async function setArchived(classId: string, archived: boolean) {
  return change(classId, idSchema, classId, async (user, id) => {
    await classes.setArchived(getDb(), user, id, archived === true);
    return archived ? "Kelas diarsipkan." : "Kelas aktif kembali.";
  });
}

const mailOptions = async () => ({ sendMail: await getMailer(), appUrl: getEnv().APP_URL });

export async function inviteStudents(classId: string, list: string): Promise<ActionState> {
  return runAction(async () => {
    const user = await staff();
    const id = idSchema.parse(classId);
    const outcome = await classes.inviteStudents(getDb(), user, id, String(list).slice(0, 60_000));
    const options = await mailOptions();
    const mail = await classes.mailClassInvites(getDb(), user, id, outcome.added, options);
    revalidatePath("/dosen", "layout");
    const notes = [`${outcome.added.length} undangan baru dicatat.`];
    if (mail.sent > 0) notes.push(`${mail.sent} email terkirim.`);
    if (mail.failed.length > 0) notes.push(`Gagal dikirim ke ${mail.failed.join(", ")}.`);
    if (outcome.added.length > 0 && (!options.sendMail || user.isDemoSandbox)) {
      notes.push("Email tidak dikirim, jadi bagikan kode kelas kepada mereka.");
    }
    if (outcome.alreadyInvited > 0) notes.push(`${outcome.alreadyInvited} sudah pernah diundang.`);
    if (outcome.alreadyEnrolled > 0) notes.push(`${outcome.alreadyEnrolled} sudah bergabung.`);
    if (outcome.invalid.length > 0) notes.push(`Tidak sah: ${outcome.invalid.slice(0, 5).join(", ")}.`);
    return notes.join(" ");
  });
}

export async function resendClassInvite(classId: string, email: string): Promise<ActionState> {
  return runAction(async () => {
    const user = await staff();
    const id = idSchema.parse(classId);
    if (!(await allowResend(`${id}|${email}`))) return "Undangan ini baru saja dikirim. Tunggu sepuluh menit.";
    const { sent } = await classes.mailClassInvites(getDb(), user, id, [String(email)], await mailOptions());
    return sent > 0 ? "Undangan dikirim ulang." : "Email belum terkirim. Minta Developer memeriksa pengaturan email.";
  });
}

export async function cancelClassInvite(classId: string, inviteId: string) {
  return change(classId, idSchema, inviteId, (user, id, invite) =>
    classes.cancelClassInvite(getDb(), user, id, invite),
  );
}

export async function saveSchedule(classId: string, input: z.input<typeof classes.scheduleSchema>) {
  return change(classId, classes.scheduleSchema, input, async (user, id, data) => {
    const changed = await classes.saveSchedule(getDb(), user, id, data);
    return changed > 0 ? `${changed} tanggal pertemuan tersimpan.` : "Tidak ada tanggal yang berubah.";
  });
}

export async function saveDeadlines(classId: string, input: z.input<typeof classes.deadlinesSchema>) {
  return change(classId, classes.deadlinesSchema, input, async (user, id, data) => {
    await classes.saveDeadlines(getDb(), user, id, data);
    return "Tenggat penilaian tersimpan.";
  });
}

// ───────────────────────── Kesiapan kelas ─────────────────────────

export async function sendReminder(classId: string, input: z.input<typeof readiness.reminderSchema>) {
  return change(classId, readiness.reminderSchema, input, async (user, id, data) => {
    const { queued, inAppOnly } = await readiness.queueLecturerReminder(getDb(), user, id, data);
    const { sendMail, appUrl } = await mailOptions();
    const usesEmail = sendMail !== null && !user.isDemoSandbox;
    // Klaim atomiknya sama seperti cron. Email dikirim setelah jawaban agar Dosen tidak menunggu server email.
    const deliver = () => runReminders(getDb(), { now: new Date(), appUrl, sendMail });
    if (usesEmail) after(deliver);
    else await deliver();
    const channel = usesEmail ? "email dan notifikasi" : "notifikasi di aplikasi";
    const quiet = inAppOnly > 0 && usesEmail ? ` ${inAppOnly} di antaranya hanya lewat notifikasi.` : "";
    return `Pengingat dikirim kepada ${queued + inAppOnly} mahasiswa lewat ${channel}.${quiet}`;
  });
}

export async function saveOpeningPlan(classId: string, input: z.input<typeof readiness.openingPlanSchema>) {
  return change(classId, readiness.openingPlanSchema, input, async (user, id, data) => {
    const total = await readiness.saveOpeningPlan(getDb(), user, id, data);
    return total > 0 ? `Rencana pembuka ${total} menit tersimpan.` : "Rencana pembuka dikosongkan.";
  });
}

export async function saveAgenda(classId: string, input: z.input<typeof readiness.agendaSchema>) {
  return change(classId, readiness.agendaSchema, input, async (user, id, data) => {
    await readiness.saveAgenda(getDb(), user, id, data);
    return "Alur kelas tersimpan.";
  });
}

// ───────────────────────── Susun materi ─────────────────────────

export async function saveMaterial(
  classId: string,
  input: z.input<typeof material.saveMaterialSchema>,
): Promise<ActionState & { confirm?: material.MaterialImpact }> {
  let confirm: material.MaterialImpact | undefined;
  const state = await change(classId, material.saveMaterialSchema, input, async (user, id, data) => {
    const result = await material.saveMaterial(getDb(), user, id, data);
    if (result.saved) return "Materi tersimpan.";
    confirm = result.impact;
  });
  return { ...state, confirm };
}

export async function saveMeeting(classId: string, input: z.input<typeof material.meetingSchema>) {
  return change(classId, material.meetingSchema, input, async (user, id, data) => {
    await material.saveMeeting(getDb(), user, id, data);
    return "Data pertemuan tersimpan.";
  });
}

export async function setRelease(classId: string, input: z.input<typeof material.releaseSchema>) {
  return change(classId, material.releaseSchema, input, async (user, id, data) => {
    const opensAt = await material.setRelease(getDb(), user, id, data);
    if (!opensAt) return "Materi ditarik. Kemajuan mahasiswa tetap tersimpan.";
    return opensAt <= new Date() ? "Materi terbuka untuk mahasiswa." : `Materi dibuka ${formatWibShort(opensAt)} WIB.`;
  });
}

// ───────────────────────── Keterampilan 4C ─────────────────────────

export async function saveScores(classId: string, input: z.input<typeof skills.saveScoresSchema>) {
  return change(classId, skills.saveScoresSchema, input, async (user, id, data) => {
    await skills.saveLecturerScores(getDb(), user, id, data);
    return "Skor tersimpan dan hasil dihitung ulang.";
  });
}

export async function finalizeScores(classId: string, input: z.input<typeof skills.finalizeSchema>) {
  return change(classId, skills.finalizeSchema, input, async (user, id, data) => {
    const count = await skills.finalizeScores(getDb(), user, id, data);
    return `${count} skor akhir ditetapkan.`;
  });
}

export async function requestImprovement(classId: string, input: z.input<typeof skills.improvementSchema>) {
  return change(classId, skills.improvementSchema, input, async (user, id, data) => {
    await skills.requestImprovement(getDb(), user, id, data);
    return "Permintaan perbaikan terkirim.";
  });
}

// ───────────────────────── Tim ─────────────────────────

export async function formTeams(classId: string, input: z.input<typeof teams.formTeamsSchema>) {
  return change(classId, teams.formTeamsSchema, input, async (user, id, data) => {
    const { moved, teamCount } = await teams.formTeams(getDb(), user, id, data);
    return moved > 0 ? `${moved} mahasiswa ditempatkan di ${teamCount} tim.` : "Semua mahasiswa sudah berada di tim yang sesuai.";
  });
}

export async function moveStudent(classId: string, input: z.input<typeof teams.moveStudentSchema>) {
  return change(classId, teams.moveStudentSchema, input, async (user, id, data) => {
    await teams.moveStudent(getDb(), user, id, data);
    return "Mahasiswa dipindahkan. Skor 4C pribadinya tetap.";
  });
}

export async function saveTeam(classId: string, input: z.input<typeof teams.teamDetailsSchema>) {
  return change(classId, teams.teamDetailsSchema, input, async (user, id, data) => {
    await teams.saveTeam(getDb(), user, id, data);
    return "Data tim tersimpan.";
  });
}

export async function pairReviews(classId: string, stageId: string) {
  return change(classId, idSchema, stageId, async (user, id, stage) => {
    const count = await teams.pairReviews(getDb(), user, id, stage);
    return `${count} pasangan telaah dibuat.`;
  });
}

// ───────────────────────── Evaluasi tahap ─────────────────────────

export async function evaluateWork(classId: string, input: z.input<typeof evaluation.evaluateSchema>) {
  return change(classId, evaluation.evaluateSchema, input, async (user, id, data) => {
    const { percent, passed } = await evaluation.evaluateWork(getDb(), user, id, data);
    return passed
      ? `Capaian ${percent}%. Tim boleh lanjut ke tahap berikutnya.`
      : `Capaian ${percent}%. Tim tertahan dan ruang kerjanya terbuka untuk perbaikan.`;
  });
}

export async function requestRevision(classId: string, input: z.input<typeof evaluation.revisionRequestSchema>) {
  return change(classId, evaluation.revisionRequestSchema, input, async (user, id, data) => {
    await evaluation.requestRevision(getDb(), user, id, data);
    return "Perbaikan diminta. Ruang kerja tim terbuka kembali.";
  });
}

export async function saveValidation(classId: string, input: z.input<typeof evaluation.lecturerValidationSchema>) {
  return change(classId, evaluation.lecturerValidationSchema, input, async (user, id, data) => {
    const result = await evaluation.saveLecturerValidation(getDb(), user, id, data);
    return `Validasi tersimpan: ${formatNumber(result.percent)}%, ${FEASIBILITY_LABEL[result.category]}.`;
  });
}

export async function resolveHazard(classId: string, input: z.input<typeof evaluation.resolveHazardSchema>) {
  return change(classId, evaluation.resolveHazardSchema, input, async (user, id, data) => {
    const status = await evaluation.resolveHazard(getDb(), user, id, data);
    return status === "EMERGENCY_REVISION"
      ? "Laporan ini dituntaskan. Masih ada laporan bahaya lain."
      : "Laporan bahaya dituntaskan.";
  });
}

export async function createTeacherInvite(
  classId: string,
  input: z.input<typeof evaluation.teacherInviteSchema>,
): Promise<ActionState & { url?: string }> {
  let url: string | undefined;
  const state = await change(classId, evaluation.teacherInviteSchema, input, async (user, id, data) => {
    const invite = await evaluation.createTeacherInvite(getDb(), user, id, data, await mailOptions());
    url = invite.url;
    if (invite.emailFailed) return "Tautan dibuat, tetapi email gagal terkirim. Salin dan kirim tautannya sendiri.";
    return invite.emailed ? "Undangan terkirim lewat email." : "Tautan undangan siap dibagikan.";
  });
  return { ...state, url };
}

export async function revokeTeacherInvite(classId: string, workId: string, inviteId: string) {
  return change(classId, idSchema, inviteId, async (user, id, invite) => {
    await evaluation.revokeTeacherInvite(getDb(), user, id, { workId: idSchema.parse(workId), inviteId: invite });
    return "Undangan dicabut.";
  });
}

export async function reopenUas(classId: string, portfolioId: string) {
  return change(classId, idSchema, portfolioId, async (user, id, portfolio) => {
    await reopenPortfolio(getDb(), user, id, portfolio);
    return "Portofolio dibuka kembali.";
  });
}

/** Menandai pemberitahuan milik Dosen sendiri sudah dibaca. */
export async function markNotificationsRead(): Promise<ActionState> {
  return runAction(async () => {
    const user = await staff();
    await getDb().notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
    revalidatePath("/dosen", "layout");
  });
}
