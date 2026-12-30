"use client";

export default function AdminError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="grid max-w-xl gap-5 py-10">
      <h1 className="text-3xl font-bold tracking-tight">Halaman belum dapat dimuat</h1>
      <p className="text-lg text-ink-soft">Ada gangguan sementara di server. Tidak ada perubahan yang hilang.</p>
      <button type="button" className="button-primary justify-self-start" onClick={() => retry()}>
        Muat ulang
      </button>
    </div>
  );
}
