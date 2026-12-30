import type { ValidationSheet } from "@/server/validation/sheet";
import { ProductFiles } from "./product-files";

/** Produk tim yang dinilai: berkas dahulu, lalu alasan dan catatan AI. */
export function ProductPanel({ sheet, token }: { sheet: ValidationSheet; token: string }) {
  const facts = [
    ["Kelas sasaran", sheet.targetGrade],
    ["Sekolah mitra", sheet.partnerSchool],
    ["Tahap", sheet.stage.name],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  const reasons = [
    ["Isi", sheet.tpack.content],
    ["Pedagogi", sheet.tpack.pedagogy],
    ["Teknologi", sheet.tpack.technology],
  ];

  return (
    <div className="mx-auto max-w-[68ch] px-4 py-8 sm:px-6 lg:mr-0 lg:py-10 lg:pr-12">
      <p className="text-ink-soft">
        Terima kasih sudah mendampingi {sheet.teamName}, {sheet.teacherName}. Lihat produknya, lalu beri skor untuk
        tujuh aspek.
      </p>
      <h1 className="mt-4 text-3xl font-bold tracking-tight text-balance sm:text-4xl">{sheet.productTitle}</h1>
      {sheet.productBrief && <p className="mt-4 text-lg">{sheet.productBrief}</p>}
      <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-ink-soft">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <a
        href="#penilaian"
        className="mt-6 inline-flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4 lg:hidden"
      >
        Langsung ke penilaian
      </a>

      <section aria-labelledby="berkas" className="mt-10">
        <h2 id="berkas" className="mb-4 text-xl font-bold tracking-tight">
          Berkas produk
        </h2>
        {sheet.files.length > 0 ? (
          <ProductFiles token={token} files={sheet.files} />
        ) : (
          <p className="text-ink-soft">
            {sheet.isDemo
              ? "Contoh ini belum memuat berkas. Pada kelas nyata, draf tim dapat diunduh di sini."
              : "Tim belum mengunggah berkas. Tanyakan kepada dosen yang mengundang Anda sebelum menilai."}
          </p>
        )}
        {sheet.externalUrl && (
          <p className="mt-4">
            <a
              href={sheet.externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4"
            >
              Buka tautan produk di {new URL(sheet.externalUrl).hostname}
            </a>
            <span className="block text-sm text-ink-soft">Terbuka di tab baru, di luar Permata.</span>
          </p>
        )}
      </section>

      <section aria-labelledby="alasan" className="mt-10">
        <h2 id="alasan" className="text-xl font-bold tracking-tight">
          Alasan tim memilih rancangan ini
        </h2>
        <dl className="mt-2 divide-y divide-line">
          {reasons.map(([label, text]) => (
            <div key={label} className="grid gap-1 py-4 sm:grid-cols-[7rem_1fr] sm:gap-6">
              <dt className="font-semibold">{label}</dt>
              <dd className="whitespace-pre-line wrap-anywhere">
                {text.trim() || <span className="text-ink-soft">Belum ditulis tim.</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="catatan-ai" className="mt-10">
        <h2 id="catatan-ai" className="text-xl font-bold tracking-tight">
          Bantuan AI yang dipakai tim
        </h2>
        {sheet.aiNotes.length === 0 ? (
          <p className="mt-4 text-ink-soft">Tim belum mencatat bantuan AI untuk tahap ini.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {sheet.aiNotes.map((note) => (
              <li key={note.id} className="grid gap-1 py-4 wrap-anywhere">
                <p className="font-semibold">{note.tool}</p>
                <p>Bagian yang dibantu: {note.assistedPart}</p>
                <p>Cara tim memeriksanya: {note.verification}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
