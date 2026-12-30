import Link from "next/link";
import type { ReactNode } from "react";

export function PageHead({ title, children, tools }: { title: string; children?: ReactNode; tools?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
      <div className="min-w-0">
        <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h1>
        {children && <div className="mt-2 max-w-[68ch] text-ink-soft">{children}</div>}
      </div>
      {tools}
    </div>
  );
}

export function Section({
  id,
  title,
  note,
  tools,
  children,
}: {
  id?: string;
  title: string;
  note?: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mt-10 scroll-mt-32 border-t border-line pt-6 md:scroll-mt-20" aria-label={title}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{title}</h2>
          {note && <p className="mt-1 max-w-[68ch] text-sm text-ink-soft">{note}</p>}
        </div>
        {tools}
      </div>
      {children}
    </section>
  );
}

const TONE = {
  done: "bg-emerald",
  active: "bg-sapphire",
  warn: "bg-amber",
  idle: "border border-control bg-surface",
} as const;
export type Tone = keyof typeof TONE;

/** Status selalu berupa titik dan teks, tidak pernah warna saja. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className="inline-flex items-baseline gap-2 text-sm font-semibold">
      <span key={tone} aria-hidden className={`tanda size-2.5 shrink-0 translate-y-px rounded-full ${TONE[tone]}`} />
      {children}
    </span>
  );
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="border-y border-line py-10">
      <p className="text-lg font-bold">{title}</p>
      <p className="mt-1 max-w-[60ch] text-ink-soft">{children}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Pilihan tampilan lewat alamat, sehingga dapat dibagikan dan dibuka ulang. */
export function LinkTabs({
  label,
  items,
}: {
  label: string;
  items: readonly { href: string; label: string; note?: string; active: boolean }[];
}) {
  return (
    <nav aria-label={label} className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <ul className="flex w-max gap-2">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              scroll={false}
              aria-current={item.active ? "page" : undefined}
              className={`flex min-h-11 items-center gap-2 rounded-lg border px-4 text-sm font-semibold whitespace-nowrap ${
                item.active ? "border-ink bg-ink text-white" : "border-control bg-surface hover:border-ink"
              }`}
            >
              {item.label}
              {item.note && <span className={item.active ? "font-medium" : "font-medium text-ink-soft"}>{item.note}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Area gulir mendatar untuk tabel lebar; dapat difokus agar bisa digulir lewat papan tombol. */
export function TableWrap({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto border-y border-line bg-surface">
      {children}
    </div>
  );
}

export const TH = "px-3 py-3 text-left text-sm font-semibold text-ink-soft whitespace-nowrap";
export const TD = "border-t border-line px-3 py-2.5 align-baseline";

export function Skeleton() {
  return (
    <div role="status" className="animate-pulse motion-reduce:animate-none">
      <span className="sr-only">Memuat halaman</span>
      <div className="h-10 w-3/5 rounded-lg bg-line" />
      <div className="mt-4 h-5 w-2/5 rounded bg-line" />
      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-3">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="h-11 rounded bg-line/70" />
          ))}
        </div>
        <div className="h-72 rounded-lg bg-line/70" />
      </div>
    </div>
  );
}
