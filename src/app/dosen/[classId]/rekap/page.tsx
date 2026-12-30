import type { Metadata } from "next";
import { safeUrl } from "@/components/dosen/labels";
import { ReopenPortfolio } from "@/components/dosen/reopen-portfolio";
import { Empty, PageHead, Section, Status, TableWrap, TD, TH } from "@/components/dosen/ui";
import { getDb } from "@/server/db";
import { getGradeOverview } from "@/server/lecturer/export";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Rekap nilai" };

export default async function GradesPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const user = await getLecturer();
  const { classroom, studentCount, recap, portfolios } = await loadPage(() => getGradeOverview(getDb(), user, classId));
  const isArchived = classroom.archivedAt !== null;
  const sent = portfolios.filter((row) => row.portfolio?.submittedAt).length;
  // Layar cukup menampilkan nilainya; email dan status lengkap ada di berkas unduhan.
  const nameColumn = recap.header.indexOf("Nama");
  const columns = recap.header.flatMap((label, i) =>
    label === "Email" || i === nameColumn || label.endsWith(": status") ? [] : [{ label, i }],
  );
  const download = `/dosen/${classId}/rekap/unduh`;

  if (studentCount === 0) {
    return (
      <>
        <PageHead title="Rekap nilai" />
        <Empty title="Belum ada nilai">Rekap terisi setelah mahasiswa bergabung dan mulai dinilai.</Empty>
      </>
    );
  }
  return (
    <>
      <PageHead
        title={`Rekap nilai ${studentCount} mahasiswa`}
        tools={
          <div className="flex flex-wrap gap-3">
            <a href={`${download}?format=xlsx`} className="button-primary">
              Unduh Excel
            </a>
            <a href={`${download}?format=csv`} className="button-secondary">
              Unduh CSV
            </a>
          </div>
        }
      >
        Berkas Excel berisi rekap, rincian 4C, evaluasi tahap tim, dan kesiapan unit. CSV berisi rekap saja. T1 sampai T4 berarti Tahap 1 sampai 4.
      </PageHead>
      <TableWrap label="Rekap nilai kelas">
        <table className="w-max min-w-full text-sm tabular-nums">
          <thead>
            <tr>
              <th scope="col" className={`${TH} sticky left-0 bg-surface align-bottom`}>
                Nama
              </th>
              {columns.map(({ label, i }) => (
                <th key={i} scope="col" className="max-w-28 px-3 py-3 text-left align-bottom text-sm font-semibold text-ink-soft">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recap.rows.map((row, n) => (
              <tr key={n}>
                <th scope="row" className={`${TD} sticky left-0 bg-surface text-left font-semibold whitespace-nowrap`}>
                  {row[nameColumn]}
                </th>
                {columns.map(({ label, i }) => {
                  const cell = row[i];
                  return (
                    <td key={i} className={`${TD} whitespace-nowrap`}>
                      {cell === null ? (
                        <span className="text-ink-soft">Belum</span>
                      ) : typeof cell === "number" ? (
                        formatNumber(cell, /^T\d (?!Capaian)/.test(label) ? 2 : 0)
                      ) : (
                        cell
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </TableWrap>
      <Section title="Portofolio UAS" note={`${sent} dari ${studentCount} mahasiswa sudah mengirim.`}>
        <ul className="border-y border-line">
          {portfolios.map(({ studentId, name, portfolio }) => {
            const url = safeUrl(portfolio?.externalUrl ?? null);
            return (
              <li
                key={studentId}
                className="grid items-center gap-x-6 border-t border-line py-1 first:border-0 sm:grid-cols-[12rem_1fr_auto]"
              >
                <span className="font-semibold">{name}</span>
                <div className="min-w-0 py-1">
                  {!portfolio ? (
                    <Status tone="idle">Belum mulai</Status>
                  ) : portfolio.submittedAt ? (
                    <Status tone="done">Terkirim {formatWibShort(portfolio.submittedAt)}</Status>
                  ) : (
                    <Status tone={portfolio.reopenedAt ? "warn" : "active"}>
                      {portfolio.reopenedAt ? "Dibuka kembali" : "Sedang disusun"}, {portfolio.done} dari {portfolio.total} butir selesai
                    </Status>
                  )}
                  {portfolio?.submittedAt && (portfolio.reflection || url) && (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold">Refleksi dan tautan</summary>
                      <p className="max-w-[68ch]">{portfolio.reflection}</p>
                      {url && (
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="inline-flex min-h-11 items-center font-semibold break-all underline underline-offset-4"
                        >
                          Buka portofolio di tab baru
                        </a>
                      )}
                    </details>
                  )}
                </div>
                {portfolio?.submittedAt && !isArchived && (
                  <div>
                    <ReopenPortfolio classId={classId} portfolioId={portfolio.id} name={name} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}
