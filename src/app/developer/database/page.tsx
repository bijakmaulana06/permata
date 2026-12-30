import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConnectForm, DatabaseTask } from "@/components/developer/database-form";
import { formatWib } from "@/lib/reminders";
import { getDatabaseView, type DatabaseView } from "@/server/developer/database";
import { getPlatform } from "@/server/edge/platform";
import { requireDeveloperPage } from "../guard";

export const metadata: Metadata = { title: "Database" };

const STATUS: Record<DatabaseView["mode"], { title: string; text: string; tone: string }> = {
  d1: {
    title: "Memakai D1 saja",
    text: "Web sudah dapat dipakai. Sambungkan Supabase agar data utama tersimpan di sana dan D1 menjadi cadangan.",
    tone: "text-ink",
  },
  supabase: {
    title: "Supabase aktif",
    text: "Setiap perubahan disalin ke D1. Bila Supabase tidak menjawab, web pindah ke D1 dengan sendirinya.",
    tone: "text-emerald",
  },
  cadangan: {
    title: "Memakai cadangan D1",
    text: "Web tetap dapat dibaca dan diisi. Data baru digabungkan ke Supabase setelah Supabase kembali menjawab.",
    tone: "text-amber",
  },
};

const STEPS = [
  "Buat proyek di Supabase. Pilih wilayah Singapura dan kata sandi database yang hanya memuat huruf dan angka.",
  "Buka proyek itu, tekan Connect, lalu pilih Transaction pooler.",
  "Salin alamatnya, ganti [YOUR-PASSWORD] dengan kata sandi database, lalu tempel di sini.",
];

export default async function DatabasePage() {
  const user = await requireDeveloperPage();
  if (!getPlatform()) notFound();
  const view = await getDatabaseView(user);
  const status = STATUS[view.mode];
  const time = (value: Date | null) => (value ? formatWib(value) : "Belum ada");
  const facts = [
    { label: "Server Supabase", value: view.host ?? "Belum disambungkan" },
    { label: "Keadaan ini sejak", value: time(view.since) },
    { label: "Pemeriksaan terakhir", value: time(view.lastCheckAt) },
    view.mode === "cadangan"
      ? { label: "Baris menunggu digabung", value: String(view.waiting) }
      : { label: "Salinan terakhir ke D1", value: time(view.lastCopyAt) },
  ];

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Database</h1>
      <section aria-labelledby="judul-keadaan" className="mt-8 border-y border-line py-8">
        <h2 id="judul-keadaan" className={`text-xl font-bold ${status.tone}`}>
          {status.title}
        </h2>
        <p className="mt-2 max-w-[62ch] text-ink-soft">
          {view.mode === "cadangan" && view.isManual
            ? "Anda memindahkannya sendiri. Web tidak kembali ke Supabase sampai Anda menekan tombol di bawah."
            : status.text}
        </p>
        {view.mode === "cadangan" && view.lastError && !view.isManual && (
          <p className="mt-2 max-w-[62ch] text-sm wrap-anywhere text-ink-soft">Galat terakhir: {view.lastError}</p>
        )}
        <dl className="mt-6 grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-sm text-ink-soft">{fact.label}</dt>
              <dd className="font-semibold wrap-anywhere tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {view.mode !== "d1" && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            {view.mode === "supabase" ? (
              <>
                <DatabaseTask task="salin" label="Salin sekarang" busyLabel="Menyalin…" hint="Salinan juga berjalan sendiri setelah setiap perubahan." />
                <DatabaseTask
                  task="cadangan"
                  label="Pindah ke D1"
                  busyLabel="Memindahkan…"
                  hint="Untuk mencoba cadangan, atau sebelum merawat Supabase."
                />
              </>
            ) : (
              <DatabaseTask
                task="kembali"
                label="Kembali ke Supabase"
                busyLabel="Menggabungkan…"
                hint="Data baru di D1 digabungkan dulu, lalu Supabase dipakai lagi."
              />
            )}
          </div>
        )}
      </section>

      <section
        aria-labelledby="judul-supabase"
        className="grid gap-x-16 gap-y-6 border-b border-line py-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
      >
        <div>
          <h2 id="judul-supabase" className="text-xl font-bold">
            {view.mode === "d1" ? "Sambungkan Supabase" : "Ganti alamat Supabase"}
          </h2>
          {view.mode === "d1" ? (
            <>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-ink-soft">
                {STEPS.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="mt-3 text-ink-soft">Tabel dibuat otomatis, lalu semua data di D1 disalin ke sana.</p>
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                Buka Supabase
              </a>
            </>
          ) : (
            <p className="mt-2 text-ink-soft">
              Gunakan setelah kata sandi database diganti, atau untuk pindah ke proyek Supabase lain yang masih kosong. Saat pindah,
              semua data disalin ke proyek baru dan proyek lama tidak dihapus.
            </p>
          )}
        </div>
        <ConnectForm account={user.email} isConnected={view.mode !== "d1"} />
      </section>

      <section aria-labelledby="judul-bentrok" className="border-b border-line py-10">
        <h2 id="judul-bentrok" className="text-xl font-bold">
          Data bentrok
        </h2>
        <p className="mt-2 max-w-[62ch] text-ink-soft">
          Terjadi bila baris yang sama berubah di Supabase dan di D1. Isi dari D1 yang dipakai karena lebih baru, dan isi
          dari Supabase tetap disimpan di tabel <code>_Conflict</code>.
        </p>
        {view.conflicts.length === 0 ? (
          <p className="mt-4 text-ink-soft">Belum pernah terjadi.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {view.conflicts.map((conflict) => (
              <li key={conflict.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_auto]">
                <span className="wrap-anywhere">
                  <strong className="font-semibold">{conflict.table}</strong>{" "}
                  {conflict.isDeleted ? "Baris dari Supabase tidak dipakai" : `Kolom berbeda: ${conflict.columns.join(", ")}`}
                </span>
                <span className="text-sm text-ink-soft">{formatWib(conflict.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="judul-kejadian" className="py-10">
        <h2 id="judul-kejadian" className="text-xl font-bold">
          Riwayat
        </h2>
        {view.events.length === 0 ? (
          <p className="mt-2 text-ink-soft">Belum ada kejadian.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {view.events.map((event) => (
              <li key={event.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_auto]">
                <span className="wrap-anywhere">{event.text}</span>
                <span className="text-sm text-ink-soft">{formatWib(event.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
