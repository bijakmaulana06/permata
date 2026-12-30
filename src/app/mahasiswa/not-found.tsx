import Link from "next/link";

export default function NotFound() {
  return (
    <div className="max-w-xl py-10">
      <h1 className="text-3xl font-bold tracking-tight">Halaman tidak ditemukan</h1>
      <p className="mt-3 text-ink-soft">Materi ini tidak ada di kelas Anda, atau alamatnya keliru.</p>
      <Link href="/mahasiswa" className="button-primary mt-6">
        Kembali ke Kelas saya
      </Link>
    </div>
  );
}
