import type { ReactNode } from "react";

export type Tone = "done" | "active" | "attention" | "idle";
const TONE_TEXT: Record<Tone, string> = {
  done: "text-emerald",
  active: "text-sapphire",
  attention: "text-amber",
  idle: "text-ink-soft",
};
const TONE_FILL: Record<Tone, string> = {
  done: "bg-emerald",
  active: "bg-sapphire",
  attention: "bg-amber",
  idle: "bg-line",
};

/** Status selalu berupa kata; bentuk potongan faset hanya mempercepat pembacaan. */
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-semibold ${TONE_TEXT[tone]}`}>
      <span key={tone} aria-hidden="true" className={`tanda h-3 w-2.5 shrink-0 -skew-x-12 rounded-[2px] ${TONE_FILL[tone]}`} />
      {children}
    </span>
  );
}

/** Bilah kemajuan yang terpotong miring seperti sisi permata, satu potong per bagian. */
export function FacetBar({ parts, label }: { parts: readonly Tone[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="flex h-3 gap-1 px-1">
      {parts.map((tone, i) => (
        <span key={`${i}-${tone}`} className={`tumbuh flex-1 -skew-x-12 rounded-[2px] ${TONE_FILL[tone]}`} />
      ))}
    </div>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="font-medium text-amber">
      {children}
    </p>
  ) : null;
}

export function Section({ id, title, intro, children }: { id?: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={id && `${id}-judul`} className="scroll-mt-28 border-t border-line pt-8">
      <h2 id={id && `${id}-judul`} className="text-2xl font-bold tracking-tight text-balance">
        {title}
      </h2>
      {intro && <p className="mt-2 max-w-[68ch] text-ink-soft">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}
