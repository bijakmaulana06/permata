import type { Metadata } from "next";
import Link from "next/link";
import { Empty, PageHead, Status, TableWrap, TD, TH } from "@/components/dosen/ui";
import { getOwnClasses } from "../_lib/context";

export const metadata: Metadata = { title: "Kelas" };

export default async function ClassesPage() {
  const classes = await getOwnClasses();
  const create = (
    <Link href="/dosen/kelas/baru" className="button-primary">
      Buat kelas
    </Link>
  );
  if (classes.length === 0) {
    return (
      <>
        <PageHead title="Belum ada kelas" />
        <Empty title="Mulai dari satu kelas" action={create}>
          Kelas baru langsung berisi 4 tahap, 16 pertemuan, dan 12 unit materi yang dapat Anda ubah.
        </Empty>
      </>
    );
  }
  return (
    <>
      <PageHead title="Kelas yang Anda ampu" tools={create} />
      <TableWrap label="Daftar kelas">
        <table className="w-full min-w-2xl">
          <thead>
            <tr>
              {["Kelas", "Semester", "Kode kelas", "Mahasiswa", "Tim", "Status"].map((label) => (
                <th key={label} scope="col" className={TH}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {classes.map((row) => (
              <tr key={row.id}>
                <td className={TD}>
                  <Link href={`/dosen/${row.id}/kesiapan`} className="flex min-h-11 flex-col justify-center hover:underline">
                    <span className="font-semibold">{row.name}</span>
                    <span className="text-sm text-ink-soft">{row.courseName}</span>
                  </Link>
                </td>
                <td className={TD}>{row.semester}</td>
                <td className={`${TD} font-semibold tabular-nums`}>{row.joinCode}</td>
                <td className={`${TD} tabular-nums`}>{row.studentCount}</td>
                <td className={`${TD} tabular-nums`}>{row.teamCount}</td>
                <td className={TD}>
                  <Status tone={row.archivedAt ? "idle" : "done"}>{row.archivedAt ? "Arsip" : "Aktif"}</Status>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
