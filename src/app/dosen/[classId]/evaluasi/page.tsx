import type { Metadata } from "next";
import Link from "next/link";
import { WORK_STATUS } from "@/components/dosen/labels";
import { Empty, LinkTabs, PageHead, Status, TableWrap, TD, TH } from "@/components/dosen/ui";
import { CLASS_MASTERY_PERCENT, STAGE_PASS_PERCENT } from "@/lib/pedagogy-rules";
import { getDb } from "@/server/db";
import { getStageBoard } from "@/server/lecturer/evaluation";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Evaluasi tahap" };

export default async function StagePage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tahap?: string }>;
}) {
  const { classId } = await params;
  const { tahap } = await searchParams;
  const user = await getLecturer();
  const board = await loadPage(() => getStageBoard(getDb(), user, classId, Number(tahap) || undefined));
  const { stage, teams, studentMastery } = board;
  const base = `/dosen/${classId}`;
  const waiting = teams.filter((team) => team.work?.status === "SUBMITTED");

  return (
    <>
      <PageHead
        title={
          teams.length === 0
            ? "Belum ada tim untuk dinilai"
            : waiting.length > 0
              ? `${waiting.length} tim menunggu penilaian Anda`
              : `${board.teamsPassed} dari ${teams.length} tim boleh lanjut`
        }
      >
        Tim lanjut bila capaian lima indikator sedikitnya {STAGE_PASS_PERCENT}% dan tidak ada skor 1.
      </PageHead>
      <div className="mb-6">
        <LinkTabs
          label="Tahap"
          items={board.stages.map((row) => ({
            href: `${base}/evaluasi?tahap=${row.number}`,
            label: `Tahap ${row.number}, ${row.name}`,
            note: row.waiting > 0 ? `${row.waiting} menunggu` : undefined,
            active: row.number === stage.number,
          }))}
        />
      </div>
      {teams.length === 0 ? (
        <Empty
          title="Bentuk tim lebih dulu"
          action={
            <Link href={`${base}/tim`} className="button-primary">
              Bentuk tim
            </Link>
          }
        >
          Produk setiap tahap dikerjakan dan dinilai per tim.
        </Empty>
      ) : (
        <>
          <TableWrap label={`Produk tim tahap ${stage.number}`}>
            <table className="w-full min-w-3xl">
              <thead>
                <tr>
                  {["Tim", "Produk", "Status", "Capaian terakhir", "Dikirim"].map((label) => (
                    <th key={label} scope="col" className={TH}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {teams.map(({ id, name, productTitle, members, work }) => (
                  <tr key={id}>
                    <th scope="row" className={`${TD} text-left whitespace-nowrap`}>
                      {work ? (
                        <Link
                          href={`${base}/evaluasi/${work.id}`}
                          className="-my-2 flex min-h-11 items-center font-semibold underline decoration-control underline-offset-4 hover:decoration-ink"
                        >
                          {name}
                        </Link>
                      ) : (
                        <span className="-my-2 flex min-h-11 items-center font-semibold">{name}</span>
                      )}
                    </th>
                    <td className={TD}>
                      {productTitle ?? <span className="text-ink-soft">Judul belum diisi</span>}
                      <span className="block text-sm text-ink-soft">{members.join(", ")}</span>
                    </td>
                    <td className={`${TD} whitespace-nowrap`}>
                      {work ? (
                        <Status tone={WORK_STATUS[work.status].tone}>{WORK_STATUS[work.status].label}</Status>
                      ) : (
                        <Status tone="idle">Belum mulai</Status>
                      )}
                      {work?.hazard && <span className="block text-sm font-semibold text-amber">Ada laporan bahaya</span>}
                    </td>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>
                      {work?.evaluation ? (
                        <>
                          <strong>{work.evaluation.percent}%</strong>
                          <span className="block text-sm text-ink-soft">
                            Putaran {work.evaluation.round}
                            {work.evaluation.hasScoreOne && ", ada skor 1"}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm text-ink-soft">Belum dinilai</span>
                      )}
                    </td>
                    <td className={`${TD} text-sm whitespace-nowrap text-ink-soft tabular-nums`}>
                      {work?.submittedAt ? formatWibShort(work.submittedAt) : "Belum"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <p className="mt-6 max-w-[68ch]">
            <strong className="tabular-nums">
              {studentMastery.met} dari {studentMastery.total} mahasiswa ({formatNumber(studentMastery.percent)}%)
            </strong>{" "}
            mencapai target {formatNumber(stage.target, 1)} pada keempat keterampilan 4C. Batas kelas {CLASS_MASTERY_PERCENT}%, atau{" "}
            {studentMastery.required} mahasiswa.{" "}
            <Link href={`${base}/keterampilan?tahap=${stage.number}`} className="font-semibold underline underline-offset-4">
              Lihat skor 4C
            </Link>
          </p>
          {stage.requirement && <p className="mt-2 max-w-[68ch] text-ink-soft">Syarat tahap: {stage.requirement}</p>}
        </>
      )}
    </>
  );
}
