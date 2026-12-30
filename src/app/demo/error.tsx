"use client";

export default function DemoError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl content-center gap-5 px-5 py-16">
      <h1 className="text-3xl font-bold tracking-tight">Mode Demo belum dapat dibuka</h1>
      <p className="text-lg text-ink-soft">Data simulasi mungkin sedang diatur ulang. Tunggu beberapa detik.</p>
      <button type="button" className="button-primary justify-self-start" onClick={() => retry()}>
        Coba lagi
      </button>
    </main>
  );
}
