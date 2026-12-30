import Link from "next/link";

export function readPage(value: string | undefined): number {
  const page = Number(value);
  return Number.isInteger(page) && page >= 1 && page <= 10_000 ? page : 1;
}

export function Pager({
  page,
  total,
  perPage,
  hrefFor,
}: {
  page: number;
  total: number;
  perPage: number;
  hrefFor: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (pages === 1) return null;
  const link = "flex min-h-11 items-center font-semibold underline underline-offset-4";
  return (
    <nav aria-label="Halaman daftar" className="mt-6 flex items-center gap-6">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} className={link}>
          Sebelumnya
        </Link>
      )}
      <span className="text-ink-soft tabular-nums">
        Halaman {page} dari {pages}
      </span>
      {page < pages && (
        <Link href={hrefFor(page + 1)} className={link}>
          Berikutnya
        </Link>
      )}
    </nav>
  );
}
