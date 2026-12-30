import type { Metadata } from "next";
import { NotificationList } from "@/components/mahasiswa/notification-list";
import { listNotifications } from "@/server/student/notifications";
import { getStudentContext } from "../_lib/context";

export const metadata: Metadata = { title: "Notifikasi" };

export default async function NotificationsPage() {
  const { db, user } = await getStudentContext();
  return (
    <div className="max-w-3xl">
      <h1 className="text-4xl font-bold tracking-tight">Notifikasi</h1>
      <NotificationList items={await listNotifications(db, user)} />
    </div>
  );
}
