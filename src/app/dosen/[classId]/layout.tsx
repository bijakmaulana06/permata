import type { ReactNode } from "react";
import { ClassSwitcher } from "@/components/dosen/class-switcher";
import { LmsShell } from "@/components/lms/shell";
import { getLecturer, getOwnClasses, getPageClass } from "../_lib/context";

export default async function ClassLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ classId: string }>;
}) {
  const { classId } = await params;
  const user = await getLecturer();
  const [classroom, classes] = await Promise.all([getPageClass(classId), getOwnClasses()]);
  const base = `/dosen/${classId}`;
  return (
    <LmsShell
      home="/dosen/kelas"
      userName={user.name ?? user.email}
      nav={[
        { href: `${base}/kesiapan`, label: "Kesiapan kelas" },
        { href: `${base}/materi`, label: "Susun materi" },
        { href: `${base}/keterampilan`, label: "Keterampilan 4C" },
        { href: `${base}/evaluasi`, label: "Evaluasi tahap" },
        { href: `${base}/tim`, label: "Tim" },
        { href: `${base}/rekap`, label: "Rekap nilai" },
        { href: `${base}/pengaturan`, label: "Pengaturan" },
      ]}
      tools={
        <ClassSwitcher
          current={classId}
          classes={classes
            .filter((row) => !row.archivedAt || row.id === classId)
            .map(({ id, name }) => ({ id, name }))}
        />
      }
    >
      {classroom.archivedAt && (
        <p className="mb-6 border-l-4 border-amber bg-surface px-4 py-3">
          Kelas ini sudah diarsipkan dan hanya dapat dibaca. Aktifkan kembali di Pengaturan untuk mengubahnya.
        </p>
      )}
      {children}
    </LmsShell>
  );
}
