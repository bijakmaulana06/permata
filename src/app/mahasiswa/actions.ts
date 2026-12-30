"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { z } from "zod";
import { CLASS_COOKIE } from "@/components/mahasiswa/cookies";
import { AccessError, type CurrentUser } from "@/server/access";
import { getDb, type Db } from "@/server/db";
import { createRateLimiter } from "@/server/rate-limit";
import { requireUser } from "@/server/session";
import { assessmentSchema, saveAssessment } from "@/server/student/assessment";
import { joinClass, joinSchema, listStudentClasses, nameSchema, reminderSchema, saveName, setReminder } from "@/server/student/classes";
import { answerQuestion, answerSchema, forumSchema, markReadingRead, saveForumQuestion } from "@/server/student/learning";
import { markNotificationsRead } from "@/server/student/notifications";
import { improvementSchema, saveImprovement, saveUas, uasSchema } from "@/server/student/portfolio";
import { toResult } from "@/server/student/result";
import {
  addTask,
  aiNoteSchema,
  answerRevision,
  deleteAiNote,
  fieldSchema,
  reviewSchema,
  revisionSchema,
  saveAiNote,
  saveReview,
  saveSharedField,
  setTaskDone,
  submitStage,
  taskSchema,
} from "@/server/student/team";
import { attachDemoFile } from "@/server/uploads";

const idSchema = z.string().min(1).max(64);
const allowJoin = createRateLimiter("kode-kelas", 10, 15 * 60_000);

/** Semua aksi: pastikan mahasiswa, jalankan, lalu segarkan ruang belajar. */
const act = <T>(run: (db: Db, user: CurrentUser) => Promise<T>) =>
  toResult(async () => {
    const user = await requireUser("STUDENT");
    const data = await run(getDb(), user);
    revalidatePath("/mahasiswa", "layout");
    return data;
  });

const openClass = async (classId: string) =>
  (await cookies()).set(CLASS_COOKIE, classId, { path: "/", maxAge: 31_536_000, sameSite: "lax", httpOnly: true });

export async function joinClassAction(input: unknown) {
  return act(async (db, user) => {
    if (!(await allowJoin(user.id))) throw new AccessError(409, "Terlalu banyak percobaan. Tunggu 15 menit, lalu coba lagi.");
    const joined = await joinClass(db, user, joinSchema.parse(input));
    await openClass(joined.classId);
    return joined;
  });
}
export async function switchClassAction(classId: unknown) {
  return act(async (db, user) => {
    const id = idSchema.parse(classId);
    const classes = await listStudentClasses(db, user);
    if (!classes.some((item) => item.id === id)) throw new AccessError(404, "Kelas tidak ditemukan.");
    await openClass(id);
  });
}
export async function saveNameAction(input: unknown) {
  return act((db, user) => saveName(db, user, nameSchema.parse(input)));
}
export async function setReminderAction(input: unknown) {
  return act((db, user) => setReminder(db, user, reminderSchema.parse(input)));
}
export async function markReadAction(id?: unknown) {
  return act((db, user) => markNotificationsRead(db, user, id === undefined ? undefined : idSchema.parse(id)));
}

export async function answerAction(input: unknown) {
  return act((db, user) => answerQuestion(db, user, answerSchema.parse(input)));
}
export async function markReadingAction(readingId: unknown) {
  return act((db, user) => markReadingRead(db, user, idSchema.parse(readingId)));
}
export async function forumAction(input: unknown) {
  return act((db, user) => saveForumQuestion(db, user, forumSchema.parse(input)));
}

export async function improvementAction(input: unknown) {
  return act((db, user) => saveImprovement(db, user, improvementSchema.parse(input)));
}
export async function assessmentAction(input: unknown) {
  return act((db, user) => saveAssessment(db, user, assessmentSchema.parse(input)));
}
export async function saveUasAction(input: unknown, submit: unknown) {
  return act((db, user) => saveUas(db, user, uasSchema.parse(input), { submit: submit === true }));
}

export async function sharedFieldAction(input: unknown) {
  return act((db, user) => saveSharedField(db, user, fieldSchema.parse(input)));
}
export async function aiNoteAction(input: unknown) {
  return act((db, user) => saveAiNote(db, user, aiNoteSchema.parse(input)));
}
export async function deleteAiNoteAction(id: unknown) {
  return act((db, user) => deleteAiNote(db, user, idSchema.parse(id)));
}
export async function addTaskAction(input: unknown) {
  return act((db, user) => addTask(db, user, taskSchema.parse(input)));
}
export async function setTaskAction(id: unknown, isDone: unknown) {
  return act((db, user) => setTaskDone(db, user, idSchema.parse(id), z.boolean().parse(isDone)));
}
export async function reviewAction(input: unknown) {
  return act((db, user) => saveReview(db, user, reviewSchema.parse(input)));
}
export async function revisionAction(input: unknown) {
  return act((db, user) => answerRevision(db, user, revisionSchema.parse(input)));
}
export async function demoFileAction(workId: unknown) {
  return act((db, user) => attachDemoFile(db, user, idSchema.parse(workId)));
}
export async function submitStageAction(workId: unknown) {
  return act((db, user) => submitStage(db, user, idSchema.parse(workId)));
}
