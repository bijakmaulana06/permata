import { FEASIBILITY_LABEL } from "@/lib/pedagogy-rules";
import type { Receipt, ValidationSheet } from "@/server/validation/sheet";
import { formatPercent, formatWib } from "./format";
import { ReceiptFocus } from "./receipt-focus";
import { ScoreGrid } from "./score-grid";

export function ValidationReceipt({ sheet, receipt }: { sheet: ValidationSheet; receipt: Receipt }) {
  const isHazard = receipt.hazardNote !== null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <ReceiptFocus inviteId={sheet.inviteId} headingId="tanda-terima" />
      <h1 id="tanda-terima" tabIndex={-1} className="text-3xl font-bold tracking-tight text-balance outline-none sm:text-4xl">
        Validasi sudah terkirim
      </h1>
      <p className="mt-4 max-w-[60ch] text-lg text-ink-soft">
        Terima kasih, {sheet.teacherName}. {sheet.teamName} dan dosennya sudah menerima penilaian Anda untuk{" "}
        {sheet.productTitle}.
      </p>

      <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-5 border-y border-line py-8">
        <ScoreGrid scores={receipt.scores.map((row) => row.score)} isHazard={isHazard} className="h-24 w-48" />
        <div>
          <p className={`text-2xl font-bold tracking-tight ${isHazard ? "text-amber" : "text-emerald"}`}>
            {FEASIBILITY_LABEL[receipt.category]}
          </p>
          <p className="mt-1 text-lg tabular-nums">
            {receipt.total} dari 28, {formatPercent(receipt.percent)}
          </p>
          <p className="mt-1 text-ink-soft">Dikirim {formatWib(receipt.submittedAt)}</p>
        </div>
      </div>

      {isHazard && (
        <section className="mt-8 rounded-lg border-2 border-amber bg-amber/10 p-5">
          <h2 className="font-bold">Kesalahan materi yang membahayakan siswa</h2>
          <p className="mt-2 whitespace-pre-line wrap-anywhere">{receipt.hazardNote}</p>
          <p className="mt-3">Produk berstatus Wajib Revisi Darurat sampai dosen memastikan bagian ini diperbaiki.</p>
        </section>
      )}

      <h2 className="mt-10 text-xl font-bold tracking-tight">Rincian penilaian</h2>
      <ul className="mt-2 divide-y divide-line">
        {receipt.scores.map((row) => (
          <li key={row.name} className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 py-4">
            <span className="font-semibold">{row.name}</span>
            <span className="font-semibold tabular-nums">{row.score} dari 4</span>
            {row.suggestion && (
              <p className="col-span-2 whitespace-pre-line wrap-anywhere text-ink-soft">{row.suggestion}</p>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-8 text-ink-soft">
        Penilaian ini tidak dapat diubah. Bila ada yang perlu diperbaiki, hubungi dosen yang mengundang Anda.
      </p>
    </div>
  );
}
