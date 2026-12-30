import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { DemoBar } from "@/components/demo/demo-bar";
import { PersonaEntry } from "@/components/demo/persona-entry";
import { ResetButton } from "@/components/demo/reset-button";
import { DEMO_ROLES } from "@/components/demo/roles";
import { PermataMark } from "@/components/permata/permata-mark";
import { DEMO_HOME, type DemoRole } from "@/server/demo/persona";
import { isDemoEnabled } from "@/server/env";
import { getCurrentUser } from "@/server/session";

export const metadata: Metadata = {
  title: "Mode Demo",
  description: "Coba ruang belajar Permata sebagai mahasiswa, dosen, guru mitra, atau koordinator tanpa membuat akun.",
};

const TASKS: Record<DemoRole, { who: string; task: string }> = {
  student: {
    who: "Rani, anggota Tim 2",
    task: "Tonton segmen video, jawab soalnya, lalu lanjutkan produk tim. Kemajuan Rani langsung terbaca di layar dosen.",
  },
  lecturer: {
    who: "Dosen pengampu kelas simulasi",
    task: "Lihat siapa yang belum siap, beri skor 4C, dan putuskan apakah tim boleh lanjut ke tahap berikutnya.",
  },
  teacher: {
    who: "Bu Ratna, guru SD tanpa akun",
    task: "Beri skor tujuh aspek pada LKPD pecahan Tim 2. Centang bahaya bagi siswa untuk melihat produk wajib direvisi.",
  },
  coordinator: {
    who: "Dosen Koordinator",
    task: "Setujui atau tolak cerita penerapan sebelum tampil di website, dan baca rubrik yang dipakai semua kelas.",
  },
};

export default async function DemoPage() {
  await connection();
  if (!isDemoEnabled()) notFound();
  const user = await getCurrentUser();
  const realName = user && !user.isDemoSandbox ? (user.name ?? user.email) : null;

  return (
    <>
      <header className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-bold">
          <PermataMark /> Permata
        </Link>
        {!user?.isDemoSandbox && (
          <Link href="/masuk" className="flex min-h-11 items-center font-semibold hover:underline">
            {realName ? "Kembali ke ruang belajar" : "Masuk dengan akun"}
          </Link>
        )}
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-20 sm:px-6 sm:pt-16">
        <h1 className="max-w-[18ch] text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">
          Coba satu kelas dari empat sisi
        </h1>
        <p className="mt-5 max-w-[60ch] text-lg text-ink-soft">
          Kelas simulasi ini berisi 32 mahasiswa dan 7 tim. Yang Anda kerjakan sebagai satu peran akan terlihat oleh
          peran lain. Semua nama dan angka adalah contoh, terpisah dari kelas nyata.
        </p>
        {realName && (
          <p className="mt-6 max-w-[60ch] rounded-lg border border-amber bg-surface p-4">
            Anda sedang masuk sebagai <strong>{realName}</strong>. Memilih Mahasiswa, Dosen, atau Koordinator akan
            mengeluarkan akun ini dari peramban. Lembar Guru Mitra dapat dibuka tanpa keluar.
          </p>
        )}

        <ul className="mt-12 divide-y divide-line border-y border-line">
          {DEMO_ROLES.map(({ role, label }) => (
            <li key={role} className="grid gap-5 py-7 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-12">
              <div>
                <h2 className="text-2xl font-bold tracking-tight">{label}</h2>
                <p className="mt-1 font-semibold">{TASKS[role].who}</p>
                <p className="mt-2 max-w-[56ch] text-ink-soft">{TASKS[role].task}</p>
              </div>
              <PersonaEntry
                role={role}
                label={label}
                realName={realName}
                isPrimary={role === "student"}
                teacherHref={DEMO_HOME.teacher}
              />
            </li>
          ))}
        </ul>

        <section className="mt-12 max-w-[60ch]">
          <h2 className="text-xl font-bold tracking-tight">Ingin mulai dari awal?</h2>
          <p className="mt-2 mb-3 text-ink-soft">
            Kelas simulasi dipakai bersama, jadi mungkin sudah berubah oleh penguji lain. Data contoh dapat dipasang
            kembali kapan saja.
          </p>
          <ResetButton className="min-h-11 font-semibold text-emerald underline underline-offset-4" />
        </section>
      </main>
      <DemoBar />
    </>
  );
}
