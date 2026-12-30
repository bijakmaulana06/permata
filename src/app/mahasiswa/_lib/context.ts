import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { CLASS_COOKIE, DATA_SAVER_COOKIE } from "@/components/mahasiswa/cookies";
import { homePathFor } from "@/lib/home-path";
import { AccessError } from "@/server/access";
import { getDb } from "@/server/db";
import { getCurrentUser } from "@/server/session";
import { acceptInvites, listStudentClasses } from "@/server/student/classes";

/** Pengguna, kelas-kelasnya, dan kelas yang sedang dibuka. Sekali per permintaan. */
export const getStudentContext = cache(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.role !== "STUDENT") redirect(homePathFor(user.role));
  const db = getDb();
  await acceptInvites(db, user);
  const [classes, jar] = await Promise.all([listStudentClasses(db, user), cookies()]);
  const active = classes.find((item) => item.id === jar.get(CLASS_COOKIE)?.value) ?? classes[0] ?? null;
  return { db, user, classes, active, isDataSaver: jar.get(DATA_SAVER_COOKIE)?.value === "1" };
});

/** Untuk halaman yang hanya bermakna di dalam kelas. Tanpa kelas, kembali ke layar kode kelas. */
export async function requireClass() {
  const context = await getStudentContext();
  if (!context.active || !context.user.name) redirect("/mahasiswa");
  return { ...context, active: context.active };
}

/** 404 dari lapisan data menjadi halaman "tidak ditemukan". */
export async function orNotFound<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AccessError && error.status === 404) notFound();
    throw error;
  }
}

export function parseNumber(value: string): number {
  if (!/^\d{1,2}$/.test(value)) notFound();
  return Number(value);
}
