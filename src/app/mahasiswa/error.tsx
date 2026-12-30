"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function StudentError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="max-w-xl py-10">
      <h1 className="text-3xl font-bold tracking-tight">Halaman ini belum dapat dimuat</h1>
      <p className="mt-3 text-ink-soft">
        Pekerjaan yang sudah tersimpan tetap aman. Periksa koneksi Anda, lalu muat ulang bagian ini.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button className="button-primary" onClick={() => retry()}>
          Muat ulang
        </button>
        <Link href="/mahasiswa" className="button-secondary">
          Kembali ke Kelas saya
        </Link>
      </div>
    </div>
  );
}
