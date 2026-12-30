import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-4 py-20">
      <h1 className="text-3xl font-bold tracking-tight">Halaman tidak ditemukan</h1>
      <p className="mt-3 text-ink-soft">Kelas, tim, atau mahasiswa ini tidak ada di daftar yang Anda ampu.</p>
      <Link href="/dosen/kelas" className="button-primary mt-6">
        Buka daftar kelas
      </Link>
    </main>
  );
}
