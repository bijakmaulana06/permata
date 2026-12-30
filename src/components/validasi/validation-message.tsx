import type { ReactNode } from "react";
import { PermataMark } from "@/components/permata/permata-mark";

/** Halaman pendek untuk tautan yang tidak dapat dibuka dan gangguan lain. */
export function ValidationMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-5 px-5 py-16">
      <p className="flex items-center gap-2 font-bold">
        <PermataMark /> Permata
      </p>
      <h1 className="text-3xl font-bold tracking-tight text-balance">{title}</h1>
      {children}
    </main>
  );
}

export function ClosedLink() {
  return (
    <ValidationMessage title="Tautan validasi ini tidak dapat dibuka">
      <p className="text-lg text-ink-soft">
        Pastikan tautan disalin utuh dari pesan undangan. Bila tetap tidak terbuka, mintalah tautan baru kepada dosen
        yang mengundang Anda.
      </p>
    </ValidationMessage>
  );
}
