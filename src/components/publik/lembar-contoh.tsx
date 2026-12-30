"use client";

import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Tabs } from "radix-ui";
import type { ReactNode } from "react";
import type { SyntaxPhase } from "@/generated/prisma/client";
import { Words } from "./kata";
import { Sheet } from "./lembar";

/** Contoh satu halaman bacaan kelas IV yang tumbuh dari fase 1 sampai 6. */
const SHEETS: Record<number, { title: string; body: ReactNode }> = {
  1: {
    title: "Tiga hal yang dicatat dari video",
    body: (
      <ol className="space-y-5 huruf-judul text-[clamp(1.75rem,3.3vw,3.1rem)] leading-[1.12]">
        <li>Satu kalimat memuat satu gagasan.</li>
        <li>Istilah baru datang setelah pengalaman.</li>
        <li>Satu perintah untuk satu tindakan.</li>
      </ol>
    ),
  },
  2: {
    title: "Satu pertanyaan sebelum kelas",
    body: (
      <>
        <blockquote className="max-w-3xl huruf-judul text-[clamp(1.75rem,3.3vw,3.1rem)] leading-[1.12] text-balance">
          Siswa kami tinggal di daerah kering. Apakah contoh genangan air tetap dekat dengan mereka?
        </blockquote>
        <p className="mt-6 max-w-xl text-ink-soft">
          Pertanyaan yang baik menyebut siswa tertentu dan keputusan yang bergantung pada jawabannya. Dosen memakainya untuk membuka kelas.
        </p>
      </>
    ),
  },
  3: {
    title: "Kalimat yang sama, sebelum dan sesudah disederhanakan",
    body: (
      <div className="space-y-8">
        <div>
          <h4 className="font-bold text-amber">Sebelum</h4>
          <p className="mt-2 max-w-3xl text-xl leading-snug text-ink-soft sm:text-2xl">
            Genangan air di halaman mengalami proses penguapan yang diakibatkan oleh adanya peningkatan suhu di lingkungan sekitar.
          </p>
        </div>
        <div>
          <h4 className="font-bold text-emerald">Sesudah</h4>
          <p className="mt-2 max-w-4xl huruf-judul text-[clamp(2rem,4.3vw,4.1rem)] leading-[1.04]">
            Genangan di halaman makin kecil. Matahari menghangatkannya. Sebagian airnya naik ke udara.
          </p>
        </div>
        <p className="max-w-2xl text-ink-soft">
          Satu kalimat panjang menjadi tiga. Kata penguapan baru diperkenalkan di halaman berikutnya, setelah siswa melihat kejadiannya.
        </p>
      </div>
    ),
  },
  4: {
    title: "Halaman untuk siswa dan alasan di baliknya",
    body: (
      <div className="grid gap-10 xl:grid-cols-[1.25fr_1fr]">
        <div className="bg-[#eef3ef] p-6 sm:p-9">
          <h4 className="huruf-judul text-[clamp(1.8rem,3vw,2.8rem)] leading-tight">Ke mana perginya genangan air?</h4>
          <PuddleDrawing />
          <ol className="list-decimal space-y-2 pl-6 text-lg font-medium sm:text-xl">
            <li>Tuang sedikit air di lantai semen.</li>
            <li>Gambar pinggirnya dengan kapur.</li>
            <li>Lihat lagi setelah 15 menit.</li>
          </ol>
          <p className="mt-5 text-lg font-bold sm:text-xl">Apa yang berubah? Ceritakan kepada temanmu.</p>
        </div>
        <dl className="space-y-6 self-center">
          <div>
            <dt className="font-bold">Alasan isi</dt>
            <dd className="mt-1 text-ink-soft">Lantai semen dipilih agar siswa tidak mengira seluruh air meresap ke tanah.</dd>
          </div>
          <div>
            <dt className="font-bold">Alasan pedagogi</dt>
            <dd className="mt-1 text-ink-soft">Siswa mengamati lebih dulu, lalu menjelaskan dengan kata sendiri sebelum mengenal istilahnya.</dd>
          </div>
          <div>
            <dt className="font-bold">Alasan teknologi</dt>
            <dd className="mt-1 text-ink-soft">Kapur dan jam dinding sudah cukup. Foto dari ponsel guru membantu membandingkan awal dan akhir.</dd>
          </div>
        </dl>
      </div>
    ),
  },
  5: {
    title: "Masukan dari tim lain",
    body: (
      <div className="grid max-w-5xl gap-10 text-xl leading-snug sm:text-2xl md:grid-cols-2">
        <div>
          <h4 className="text-base font-bold text-emerald">Dua pujian</h4>
          <p className="mt-3 font-semibold">Garis kapur membuat perubahan terlihat tanpa alat ukur.</p>
          <p className="mt-4 font-semibold">Setiap langkah bisa dikerjakan siswa sendiri.</p>
        </div>
        <div>
          <h4 className="text-base font-bold text-amber">Dua saran</h4>
          <p className="mt-3 font-semibold">Siapkan pilihan kegiatan untuk hari hujan.</p>
          <p className="mt-4 font-semibold">Sebutkan jumlah air, misalnya dua sendok makan.</p>
        </div>
      </div>
    ),
  },
  6: {
    title: "Yang diperbaiki dan dicatat",
    body: (
      <div className="max-w-5xl">
        <p className="huruf-judul text-[clamp(1.75rem,3.3vw,3.1rem)] leading-[1.12] text-balance">
          “Tuang sedikit air” menjadi “Tuang dua sendok makan air”.
        </p>
        <dl className="mt-10 grid gap-x-12 gap-y-6 border-t border-line pt-8 sm:grid-cols-3">
          <div>
            <dt className="font-bold">Alat AI</dt>
            <dd className="mt-1 text-ink-soft">Asisten penulisan, untuk tiga pilihan judul halaman.</dd>
          </div>
          <div>
            <dt className="font-bold">Bagian yang dibantu</dt>
            <dd className="mt-1 text-ink-soft">Judul saja. Langkah kegiatan ditulis dan dicoba oleh tim.</dd>
          </div>
          <div>
            <dt className="font-bold">Pemeriksaan tim</dt>
            <dd className="mt-1 text-ink-soft">Isi dicocokkan dengan buku guru, lalu dibaca keras-keras.</dd>
          </div>
        </dl>
      </div>
    ),
  },
};

function PuddleDrawing() {
  return (
    <svg viewBox="0 0 520 190" role="img" aria-label="Genangan air yang sudah menyusut di dalam garis kapur." className="my-5 h-auto w-full">
      <path d="M58 104c4-46 88-66 168-62s214-14 236 42-52 82-150 80-142 16-206 4S54 140 58 104Z" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeDasharray="26 9 40 7" />
      <path d="M126 108c6-28 62-38 118-36s136-8 150 26-40 44-104 43-92 10-128 3-40-14-36-36Z" fill="#8db8c9" />
      <path d="M186 96c22-9 58-11 88-9M300 118c26 1 44-3 56-9" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function ExampleSheet({ phases }: { phases: SyntaxPhase[] }) {
  return (
    <Sheet>
      <div className="mx-auto max-w-[88rem] px-5 pt-24 pb-14 sm:px-10 sm:pt-28 sm:pb-20">
        <h2 className="judul-2 singkap max-w-4xl">
          <Words>Satu halaman bacaan kelas IV, dari catatan sampai revisi</Words>
        </h2>
        <p className="mt-6 max-w-2xl text-lg text-ink-soft">
          Mahasiswa menulis isi untuk siswa SD melalui enam fase. Pilih fase untuk melihat hasil kerjanya. Seluruh isi lembar ini adalah contoh.
        </p>
        <Tabs.Root
          defaultValue="3"
          onValueChange={() => requestAnimationFrame(() => ScrollTrigger.refresh())}
          className="mt-10 grid gap-10 lg:grid-cols-[15rem_1fr] lg:gap-16"
        >
          <Tabs.List aria-label="Fase contoh" className="grid grid-cols-2 content-start gap-x-4 lg:grid-cols-1">
            {phases.map((phase) => (
              <Tabs.Trigger
                key={phase.number}
                value={String(phase.number)}
                className="flex min-h-12 items-center gap-3 border-b border-line py-2 text-left leading-tight text-ink-soft transition-colors hover:text-ink data-[state=active]:border-ink data-[state=active]:font-bold data-[state=active]:text-ink"
              >
                <span className="w-4 tabular-nums">{phase.number}</span>
                {phase.name}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
          {phases.map((phase) => (
            <Tabs.Content key={phase.number} value={String(phase.number)} forceMount className="min-w-0 data-[state=inactive]:hidden lg:min-h-[28rem]">
              <h3 className="text-lg font-bold">{SHEETS[phase.number]?.title}</h3>
              <p className="mt-1 mb-9 text-ink-soft">{phase.duration}</p>
              {SHEETS[phase.number]?.body}
            </Tabs.Content>
          ))}
        </Tabs.Root>
      </div>
    </Sheet>
  );
}
