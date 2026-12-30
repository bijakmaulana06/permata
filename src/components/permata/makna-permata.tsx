const PARTS = [
  { part: "Enam belas sisi", meaning: "Enam belas pertemuan. Sisi bawah untuk memahami dan merancang, sisi atap untuk membuat dan menerapkan." },
  { part: "Cahaya di dalam", meaning: "Persiapan Anda sebelum kelas. Satu sisi menyala setelah unitnya Siap." },
  { part: "Rangka", meaning: "Tim Anda. Setiap anggota memegang satu bagian, dan semuanya saling mengunci." },
  { part: "Mahkota terbuka", meaning: "Karya yang keluar dari kampus menuju siswa SD, setelah diperiksa guru mitra." },
];

/** Arti bentuk bangunan, dalam satu lipatan yang dibuka bila dibutuhkan. */
export function PermataMeaning({ className = "" }: { className?: string }) {
  return (
    <details className={className}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">Apa arti bentuk ini?</summary>
      <dl className="mx-auto mt-2 grid max-w-xl gap-x-8 gap-y-4 text-left sm:grid-cols-2">
        {PARTS.map(({ part, meaning }) => (
          <div key={part}>
            <dt className="font-semibold">{part}</dt>
            <dd className="text-ink-soft">{meaning}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
