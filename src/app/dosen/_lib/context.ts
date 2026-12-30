import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { homePathFor } from "@/lib/home-path";
import { AccessError, isStaff } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import { getDb } from "@/server/db";
import { listClasses } from "@/server/lecturer/classes";
import { getCurrentUser } from "@/server/session";

/** Dosen atau Dosen Koordinator yang sedang masuk. Peran lain diarahkan ke ruangnya. */
export const getLecturer = cache(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (!isStaff(user)) redirect(homePathFor(user.role));
  return user;
});

export const getOwnClasses = cache(async () => listClasses(getDb(), await getLecturer()));

/** Menjalankan pembacaan data halaman. Data yang tidak boleh dilihat menjadi halaman 404. */
export async function loadPage<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof AccessError && error.status === 404) notFound();
    throw error;
  }
}

export const getPageClass = cache(async (classId: string) => {
  const user = await getLecturer();
  return loadPage(() => getStaffClass(getDb(), user, classId));
});

/** Kelas bawaan untuk tautan lama tanpa id kelas: kelas aktif terbaru. */
export async function redirectToClass(section: string): Promise<never> {
  const active = (await getOwnClasses()).filter((row) => !row.archivedAt);
  if (section === "kesiapan" && active.length !== 1) redirect("/dosen/kelas");
  redirect(active[0] ? `/dosen/${active[0].id}/${section}` : "/dosen/kelas");
}
