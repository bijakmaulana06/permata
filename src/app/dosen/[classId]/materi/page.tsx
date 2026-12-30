import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, Status, TableWrap, TD, TH } from "@/components/dosen/ui";
import { getDb } from "@/server/db";
import { formatWibShort } from "@/server/lecturer/format";
import { listMaterials } from "@/server/lecturer/material";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Susun materi" };

export default async function MaterialsPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const user = await getLecturer();
  const now = new Date();
  const { meetings } = await loadPage(() => listMaterials(getDb(), user, classId));
  const stateOf = (opensAt: Date | null) =>
    !opensAt
      ? ({ tone: "idle", label: "Belum dibagikan" } as const)
      : opensAt <= now
        ? ({ tone: "done", label: "Terbuka" } as const)
        : ({ tone: "active", label: `Dibuka ${formatWibShort(opensAt)}` } as const);
  const next = meetings.find((meeting) => meeting.startsAt && meeting.startsAt > now && (!meeting.opensAt || meeting.opensAt > now));
  const openCount = meetings.filter((meeting) => meeting.opensAt && meeting.opensAt <= now).length;

  return (
    <>
      <PageHead
        title={`${openCount} dari ${meetings.length} pertemuan sudah terbuka`}
        tools={
          next && (
            <Link href={`/dosen/${classId}/materi/${next.number}`} className="button-primary">
              Susun pertemuan {next.number}
            </Link>
          )
        }
      >
        Bagi video menjadi segmen pendek, tulis satu soal per segmen, lalu atur kapan materinya dibuka.
      </PageHead>
      <TableWrap label="Materi setiap pertemuan">
        <table className="w-full min-w-3xl">
          <thead>
            <tr>
              {["Pertemuan", "Tahap", "Unit wajib", "Kelas", "Materi", "Pemeriksaan"].map((label) => (
                <th key={label} scope="col" className={TH}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {meetings.map((meeting) => {
              const required = meeting.units.filter((unit) => unit.isRequired);
              const issueCount = required.reduce((sum, unit) => sum + unit.issues.length, 0);
              const state = stateOf(meeting.opensAt);
              return (
                <tr key={meeting.id}>
                  <td className={TD}>
                    <Link href={`/dosen/${classId}/materi/${meeting.number}`} className="-my-2 flex min-h-11 items-center gap-3 font-semibold hover:underline">
                      <span className="w-6 shrink-0 text-right text-ink-soft tabular-nums">{meeting.number}</span>
                      <span className="max-w-[44ch]">{meeting.title}</span>
                    </Link>
                  </td>
                  <td className={`${TD} text-sm text-ink-soft`}>{meeting.stage.name}</td>
                  <td className={`${TD} text-sm`}>
                    {required.length > 0 ? required.map((unit) => `Unit ${unit.number}`).join(", ") : <span className="text-ink-soft">Tidak ada</span>}
                  </td>
                  <td className={`${TD} text-sm whitespace-nowrap tabular-nums`}>
                    {meeting.startsAt ? formatWibShort(meeting.startsAt) : "Belum diatur"}
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    <Status tone={state.tone}>{state.label}</Status>
                  </td>
                  <td className={`${TD} whitespace-nowrap`}>
                    {issueCount > 0 ? <Status tone="warn">{issueCount} perlu dilengkapi</Status> : <span className="text-sm text-ink-soft">Lengkap</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </TableWrap>
    </>
  );
}
