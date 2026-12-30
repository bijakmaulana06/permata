import type { Metadata } from "next";
import Link from "next/link";
import { GateForm, HazardPanel, RevisionRequest, TeacherInvites, ValidationForm } from "@/components/dosen/evaluation";
import { EDIT_FIELD, safeUrl, WORK_STATUS } from "@/components/dosen/labels";
import { PageHead, Section, Status, TableWrap, TD, TH } from "@/components/dosen/ui";
import { formatBytes } from "@/components/validasi/format";
import { FEASIBILITY_LABEL } from "@/lib/pedagogy-rules";
import { getDb } from "@/server/db";
import { isEmailEnabled } from "@/server/env";
import { getSettings } from "@/server/settings";
import { getWorkReview, type WorkReview } from "@/server/lecturer/evaluation";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import { getLecturer, getPageClass, loadPage } from "../../../_lib/context";

export const metadata: Metadata = { title: "Evaluasi tim" };

export default async function WorkPage({ params }: { params: Promise<{ classId: string; workId: string }> }) {
  const { classId, workId } = await params;
  const user = await getLecturer();
  const [review, classroom] = await Promise.all([
    loadPage(() => getWorkReview(getDb(), user, classId, workId)),
    getPageClass(classId),
  ]);
  const { team, stage, status, isArchived } = review;
  const hazards = review.validations.filter((row) => row.hasHazard && !row.hazardResolvedAt);
  const lecturer = review.validations.find((row) => row.kind === "LECTURER");
  const teachers = review.validations.filter((row) => row.kind === "PARTNER_TEACHER");
  const url = safeUrl(review.externalUrl);

  const blockedReason = isArchived
    ? "Kelas ini sudah diarsipkan."
    : hazards.length > 0
      ? "Tuntaskan laporan bahaya sebelum menilai tahap ini."
      : status === "SUBMITTED"
        ? null
        : status === "PASSED"
          ? "Tim sudah boleh lanjut. Skor putaran terakhir ada di bawah."
          : status === "DRAFT"
            ? "Tim belum mengirim produk tahap ini. Penilaian terbuka setelah mereka mengirimnya."
            : "Tim sedang memperbaiki produknya. Penilaian terbuka lagi setelah mereka mengirim ulang.";

  return (
    <>
      <PageHead title={team.productTitle ?? `Produk ${team.name}`}>
        <p>
          {team.name}, Tahap {stage.number} {stage.name}.{" "}
          <Link href={`/dosen/${classId}/evaluasi?tahap=${stage.number}`} className="font-semibold text-ink underline underline-offset-4">
            Kembali ke semua tim
          </Link>
        </p>
        <div className="mt-2 text-ink">
          <Status tone={WORK_STATUS[status].tone}>
            {WORK_STATUS[status].label}
            {review.submittedAt && status !== "DRAFT" && `, dikirim ${review.submittedBy ?? "tim"} pada ${formatWibShort(review.submittedAt)}`}
          </Status>
        </div>
      </PageHead>
      <HazardPanel
        classId={classId}
        workId={workId}
        disabled={isArchived}
        hazards={hazards.map(({ id, by, hazardNote, submittedAt }) => ({ id, by, note: hazardNote, submittedAt }))}
      />
      <div className="grid items-start gap-x-12 gap-y-10 lg:grid-cols-[1fr_27rem]">
        <div className="min-w-0 space-y-8">
          <Product review={review} url={url} />
        </div>
        <section aria-label="Keputusan tahap" className="rounded-xl border border-line bg-surface p-5">
          <h2 className="mb-2 text-xl font-bold tracking-tight">Keputusan tahap</h2>
          <GateForm
            classId={classId}
            workId={workId}
            indicators={review.indicators}
            isReassessment={review.evaluations.length > 0}
            blockedReason={blockedReason}
          />
          {!isArchived && (status === "SUBMITTED" || status === "PASSED") && hazards.length === 0 && (
            <RevisionRequest classId={classId} workId={workId} />
          )}
        </section>
      </div>

      {(review.evaluations.length > 0 || review.revisions.length > 0) && (
        <Section title="Riwayat keputusan dan revisi">
          <History review={review} />
        </Section>
      )}

      <Section title="Validasi produk" note="Tujuh aspek dinilai Dosen dan Guru Mitra secara terpisah, lalu dibandingkan di sini.">
        <Comparison aspects={review.aspects} lecturer={lecturer} teachers={teachers} />
        <div className="mt-8 grid items-start gap-x-12 gap-y-10 lg:grid-cols-2">
          {!isArchived && (
            <details open={!lecturer && teachers.length > 0}>
              <summary className="min-h-12 cursor-pointer border-b border-line py-3 text-lg font-bold tracking-tight">
                {lecturer ? "Perbarui validasi Dosen" : "Isi validasi Dosen"}
              </summary>
              <ValidationForm classId={classId} workId={workId} aspects={review.aspects} previous={lecturer?.scores ?? null} />
            </details>
          )}
          <div>
            <h3 className="mb-3 border-b border-line py-3 text-lg font-bold tracking-tight">Undangan Guru Mitra</h3>
            <TeacherInvites
              classId={classId}
              workId={workId}
              invites={review.invites}
              defaultSchool={team.partnerSchool ?? ""}
              canMail={isEmailEnabled(await getSettings()) && !classroom.isDemoSandbox}
              disabled={isArchived}
            />
          </div>
        </div>
      </Section>

      <Section title="Catatan perubahan" note="Enam puluh perubahan terakhir di ruang kerja tim.">
        {review.edits.length === 0 ? (
          <p className="text-ink-soft">Belum ada perubahan yang tercatat.</p>
        ) : (
          <ul className="max-h-[28rem] overflow-y-auto border-y border-line">
            {review.edits.map((edit) => (
              <li key={edit.id} className="grid gap-x-6 border-t border-line py-2.5 first:border-0 md:grid-cols-[14rem_1fr]">
                <span className="text-sm text-ink-soft tabular-nums">
                  {formatWibShort(edit.at)}
                  <span className="block">{edit.by}</span>
                </span>
                <span className="min-w-0 break-words">
                  <span className="font-semibold">{EDIT_FIELD[edit.field] ?? edit.field}</span>
                  {edit.after && <span className="block">{edit.after}</span>}
                  {edit.before && (
                    <details>
                      <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Isi sebelumnya</summary>
                      <p className="text-ink-soft">{edit.before}</p>
                    </details>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function Product({ review, url }: { review: WorkReview; url: string | null }) {
  const { team, tpack } = review;
  const reasons = [
    ["Isi", tpack.content],
    ["Cara mengajar", tpack.pedagogy],
    ["Teknologi", tpack.technology],
  ] as const;
  return (
    <>
      <div>
        <h2 className="text-xl font-bold tracking-tight">Produk tim</h2>
        {team.productBrief && <p className="mt-2 max-w-[68ch]">{team.productBrief}</p>}
        <p className="mt-2 text-ink-soft">
          {[team.targetGrade, team.partnerSchool].filter(Boolean).join(", ")}
          {(team.targetGrade || team.partnerSchool) && ". "}
          Yang harus diserahkan: {review.stage.deliverable}.
        </p>
        {url && (
          <a href={url} target="_blank" rel="noopener noreferrer nofollow" className="button-secondary mt-4">
            Buka produk di tab baru
          </a>
        )}
        {review.externalUrl && !url && <p className="mt-2 break-all text-ink-soft">{review.externalUrl}</p>}
        {review.files.length > 0 && (
          <ul className="mt-4 border-y border-line">
            {review.files.map((file) => (
              <li key={file.id} className="border-t border-line first:border-0">
                <a href={`/api/uploads/${file.id}/download`} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2">
                  <span className="font-semibold break-all underline underline-offset-4">{file.name}</span>
                  <span className="text-sm text-ink-soft tabular-nums">
                    {formatBytes(Number(file.sizeBytes))}, {file.uploader}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        {!review.externalUrl && review.files.length === 0 && (
          <p className="mt-3 text-ink-soft">Tim belum menambahkan tautan atau berkas.</p>
        )}
      </div>
      <div>
        <h2 className="text-xl font-bold tracking-tight">Alasan rancangan</h2>
        <dl className="mt-2 border-y border-line">
          {reasons.map(([label, text]) => (
            <div key={label} className="grid gap-x-6 border-t border-line py-3 first:border-0 sm:grid-cols-[9rem_1fr]">
              <dt className="font-semibold">{label}</dt>
              <dd className={text ? "max-w-[68ch]" : "text-ink-soft"}>{text || "Belum diisi"}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <h2 className="text-xl font-bold tracking-tight">Penggunaan AI</h2>
        {review.aiNotes.length === 0 ? (
          <p className="mt-2 text-ink-soft">Tim tidak mencatat penggunaan AI.</p>
        ) : (
          <ul className="mt-2 border-y border-line">
            {review.aiNotes.map((note) => (
              <li key={note.id} className="border-t border-line py-3 first:border-0">
                <p>
                  <strong>{note.tool}</strong>: {note.assistedPart}
                </p>
                <p className="text-ink-soft">Pemeriksaan tim: {note.verification}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h2 className="text-xl font-bold tracking-tight">Telaah tim lain</h2>
        {!review.peerReview ? (
          <p className="mt-2 text-ink-soft">Tahap ini belum memiliki pasangan telaah untuk tim ini.</p>
        ) : review.peerReview.reviews.length === 0 ? (
          <p className="mt-2 text-ink-soft">{review.peerReview.team} belum mengirim telaah.</p>
        ) : (
          <ul className="mt-2 border-y border-line">
            {review.peerReview.reviews.map((row) => (
              <li key={row.id} className="border-t border-line py-3 first:border-0">
                <p className="font-semibold">
                  {row.author}, {review.peerReview!.team}
                </p>
                <p>{row.praise}</p>
                <p className="text-ink-soft">Saran: {row.suggestion}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-sm text-ink-soft">Nama penelaah hanya terlihat oleh Dosen.</p>
      </div>
      <p className="text-sm text-ink-soft">
        Anggota: {team.members.map((member) => (member.duty ? `${member.name} (${member.duty})` : member.name)).join(", ")}.
      </p>
    </>
  );
}

function History({ review }: { review: WorkReview }) {
  const entries = [
    ...review.evaluations.map((row) => ({
      key: `putaran-${row.round}`,
      at: row.decidedAt,
      title: `Putaran ${row.round}: capaian ${row.percent}%, ${row.passed ? "boleh lanjut" : "tertahan"}`,
      lines: [`Skor ${row.scores.map((score) => score ?? "belum").join(", ")}. Dinilai ${row.evaluator}.`, row.note],
    })),
    ...review.revisions.map((row) => ({
      key: row.id,
      at: row.createdAt,
      title: row.source === "LECTURER" ? "Catatan Dosen" : "Masukan Guru Mitra",
      lines: [row.feedback, row.decision && `Tanggapan tim: ${row.decision}`, row.reason && `Alasan: ${row.reason}`],
    })),
  ].toSorted((a, b) => b.at.getTime() - a.at.getTime());
  return (
    <ol className="border-y border-line">
      {entries.map((entry) => (
        <li key={entry.key} className="grid gap-x-6 border-t border-line py-3 first:border-0 md:grid-cols-[14rem_1fr]">
          <span className="text-sm text-ink-soft tabular-nums">{formatWibShort(entry.at)}</span>
          <div className="max-w-[68ch]">
            <p className="font-semibold">{entry.title}</p>
            {entry.lines.map((line, i) => line && <p key={i}>{line}</p>)}
          </div>
        </li>
      ))}
    </ol>
  );
}

type Validation = WorkReview["validations"][number];

function Comparison({
  aspects,
  lecturer,
  teachers,
}: {
  aspects: WorkReview["aspects"];
  lecturer: Validation | undefined;
  teachers: Validation[];
}) {
  if (!lecturer && teachers.length === 0) {
    return <p className="text-ink-soft">Belum ada validasi. Isi validasi Anda atau undang Guru Mitra di bawah ini.</p>;
  }
  const columns = [...(lecturer ? [lecturer] : []), ...teachers];
  return (
    <TableWrap label="Perbandingan validasi">
      <table className="w-full min-w-xl">
        <thead>
          <tr>
            <th scope="col" className={TH}>
              Aspek
            </th>
            {columns.map((row) => (
              <th key={row.id} scope="col" className={`${TH} align-bottom`}>
                {row.kind === "LECTURER" ? "Dosen" : "Guru Mitra"}
                <span className="block font-normal">{row.by}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {aspects.map((aspect, i) => {
            const scores = columns.flatMap((row) => row.scores[i].score ?? []);
            const isApart = scores.length > 1 && Math.max(...scores) - Math.min(...scores) >= 2;
            return (
              <tr key={aspect.id}>
                <th scope="row" className={`${TD} text-left font-semibold`}>
                  {aspect.name}
                  {isApart && <span className="block text-sm text-amber">Penilaian berbeda jauh</span>}
                </th>
                {columns.map((row) => (
                  <td key={row.id} className={`${TD} max-w-xs`}>
                    <strong className="tabular-nums">{row.scores[i].score ?? "Belum"}</strong>
                    {row.scores[i].suggestion && <span className="block text-sm text-ink-soft">{row.scores[i].suggestion}</span>}
                  </td>
                ))}
              </tr>
            );
          })}
          <tr>
            <th scope="row" className={`${TD} text-left font-semibold`}>
              Hasil
            </th>
            {columns.map((row) => (
              <td key={row.id} className={TD}>
                <strong className="tabular-nums">{formatNumber(row.percent)}%</strong>
                <span className="block text-sm">{FEASIBILITY_LABEL[row.category]}</span>
                {row.hasHazard && (
                  <span className="block text-sm font-semibold text-amber">
                    {row.hazardResolvedAt ? `Laporan bahaya tuntas ${formatWibShort(row.hazardResolvedAt)}` : "Melaporkan bahaya bagi siswa"}
                  </span>
                )}
                <span className="block text-sm text-ink-soft tabular-nums">{formatWibShort(row.submittedAt)}</span>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </TableWrap>
  );
}
