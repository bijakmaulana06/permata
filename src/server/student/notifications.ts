import type { CurrentUser } from "@/server/access";
import type { Db } from "@/server/db";

export async function listNotifications(db: Db, user: CurrentUser, take = 50) {
  const rows = await db.notification.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take,
  });
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    // Hanya alamat di dalam aplikasi yang boleh menjadi tautan.
    href: row.href && /^\/(?![/\\])/.test(row.href) ? row.href : null,
    isRead: row.readAt !== null,
    createdAt: row.createdAt,
  }));
}

export const countUnread = (db: Db, user: CurrentUser) =>
  db.notification.count({ where: { userId: user.id, readAt: null } });

/** Tanpa `id`: tandai semuanya. Hanya baris milik pengguna yang tersentuh. */
export async function markNotificationsRead(db: Db, user: CurrentUser, id?: string) {
  await db.notification.updateMany({
    where: { userId: user.id, readAt: null, ...(id ? { id } : {}) },
    data: { readAt: new Date() },
  });
}
