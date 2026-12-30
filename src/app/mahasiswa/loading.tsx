export default function Loading() {
  return (
    <div role="status" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Memuat ruang belajar…</span>
      <div className="h-9 w-3/4 max-w-lg rounded bg-line" />
      <div className="mt-4 h-5 w-1/2 max-w-sm rounded bg-line/70" />
      <div className="mt-10 h-72 max-w-3xl rounded-lg bg-line/50" />
    </div>
  );
}
