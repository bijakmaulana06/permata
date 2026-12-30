import { FacetGlyph } from "./facet-glyph";
import { FACET_STYLE, type FacetStatus } from "./types";

const ORDER: readonly FacetStatus[] = ["COMPLETED", "ACTIVE", "NEEDS_GUIDANCE", "LOCKED"];

/** Arti warna dan penanda faset. */
export function PermataLegend({ className = "" }: { className?: string }) {
  return (
    <ul aria-label="Arti warna faset" className={`flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink ${className}`}>
      {ORDER.map((status) => (
        <li key={status} className="flex items-center gap-2">
          <svg viewBox="-11 -11 22 22" className="size-5 shrink-0" aria-hidden="true">
            <path d="M-6-10H6l4 5v10l-4 5H-6l-4-5V-5z" fill={FACET_STYLE[status].color} />
            <FacetGlyph status={status} color={status === "LOCKED" ? "#16181d" : "#ffffff"} />
          </svg>
          {FACET_STYLE[status].label}
        </li>
      ))}
    </ul>
  );
}
