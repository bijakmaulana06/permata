import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { LmsShell } from "@/components/lms/shell";
import { DataSaverProvider, DataSaverToggle } from "@/components/mahasiswa/data-saver";
import { countUnread } from "@/server/student/notifications";
import { getStudentContext } from "./_lib/context";

export const metadata: Metadata = { title: { default: "Kelas saya", template: "%s | Permata" } };

const NAV = [
  { href: "/mahasiswa", label: "Kelas saya", exact: true },
  { href: "/mahasiswa/belajar", label: "Belajar" },
  { href: "/mahasiswa/tim", label: "Tim" },
  { href: "/mahasiswa/portofolio", label: "Portofolio" },
];

export default async function StudentLayout({ children }: { children: ReactNode }) {
  const { db, user, isDataSaver } = await getStudentContext();
  const unread = await countUnread(db, user);
  return (
    <DataSaverProvider initial={isDataSaver}>
      <LmsShell
        home="/mahasiswa"
        nav={NAV}
        userName={user.name ?? user.email}
        tools={
          <>
            <DataSaverToggle />
            <Link
              href="/mahasiswa/notifikasi"
              aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}
              className="relative grid size-11 place-items-center"
            >
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M6 16V10.5a6 6 0 0 1 12 0V16l1.5 2h-15zM10 20.5h4" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
              {unread > 0 && (
                <span className="absolute top-1 right-0.5 min-w-5 rounded-full bg-sapphire px-1 text-center text-xs leading-5 font-bold text-white tabular-nums">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
          </>
        }
      >
        {children}
      </LmsShell>
    </DataSaverProvider>
  );
}
