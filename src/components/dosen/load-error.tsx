"use client";

import Link from "next/link";
import { useEffect } from "react";

export function LoadError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="mx-auto max-w-xl py-16">
      <h1 className="text-3xl font-bold tracking-tight">Halaman ini gagal dimuat</h1>
      <p className="mt-3 text-ink-soft">
        Data Anda tidak berubah. Coba muat lagi; bila tetap gagal, buka kelas lain atau hubungi Dosen Koordinator.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" className="button-primary" onClick={() => retry()}>
          Muat lagi
        </button>
        <Link href="/dosen/kelas" className="button-secondary">
          Buka daftar kelas
        </Link>
      </div>
    </div>
  );
}
