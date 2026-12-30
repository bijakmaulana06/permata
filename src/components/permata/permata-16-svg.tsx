"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { FacetGlyph } from "./facet-glyph";
import { FACET_STYLE, type Facet, type FacetStatus, type PermataViewProps } from "./types";

type Point = readonly [number, number];

const GIRDLE = 128;
const CROWN = 46;
const RIM = 194;
const EIGHTH = Math.PI / 4;

/** Sudut 0 di atas, searah jarum jam. */
const at = (angle: number, radius: number): Point => [
  Math.round(Math.sin(angle) * radius * 10) / 10,
  Math.round(-Math.cos(angle) * radius * 10) / 10,
];
const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const path = (...points: Point[]) => `M${points.map((point) => point.join(" ")).join("L")}Z`;
const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Bangunan dilihat dari atas; delapan dinding kaca direbahkan ke luar. */
const SIDES = Array.from({ length: 8 }, (_, i) => {
  const [a, b, center] = [i * EIGHTH, (i + 1) * EIGHTH, (i + 0.5) * EIGHTH];
  const [g0, g1] = [at(a, GIRDLE), at(b, GIRDLE)];
  const [c0, c1] = [at(a, CROWN), at(b, CROWN)];
  const apex = middle(c0, c1);
  // Dinding menyempit ke arah alas, seperti bangunan aslinya.
  const [o0, o1] = [at(center - 0.225, RIM), at(center + 0.225, RIM)];
  const foot = middle(o0, o1);
  return {
    bay: path(g0, g1, o1, o0),
    brace: `M${g0.join(" ")}L${foot.join(" ")}L${g1.join(" ")}`,
    bayLabel: at(center, 151),
    roof: path(g0, g1, apex),
    grid: [0.25, 0.5].map((t) => `M${mix(g0, apex, t).join(" ")}L${mix(g1, apex, t).join(" ")}`).join(""),
    roofLabel: at(center, 93),
    glass: path(g0, c0, apex) + path(g1, apex, c1),
  };
});
const MEETINGS = Array.from({ length: 16 }, (_, i) => i + 1);
const CROWN_PATH = path(...Array.from({ length: 8 }, (_, i) => at(i * EIGHTH, CROWN)));

const TEXT_COLOR: Record<FacetStatus, string> = {
  LOCKED: "#16181d",
  ACTIVE: "#ffffff",
  COMPLETED: "#ffffff",
  NEEDS_GUIDANCE: "#ffffff",
};

/** Permata 2D: enam belas faset terlihat sekaligus, tanpa WebGL. */
export function Permata16SvgFallback({ facets, selected, onFacetClick, celebrate, className }: PermataViewProps) {
  const [pointed, setPointed] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const hatch = useId();
  const shown = facets.find((facet) => facet.meetingNumber === (pointed ?? focused ?? selected));

  function press(event: KeyboardEvent, n: number) {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    onFacetClick?.(n);
  }

  function renderFacet(n: number, facet: Facet | undefined) {
    const side = SIDES[(n - 1) % 8];
    const roof = n > 8;
    const status = facet?.status ?? "LOCKED";
    const shape = roof ? side.roof : side.bay;
    const [x, y] = roof ? side.roofLabel : side.bayLabel;
    const ink = TEXT_COLOR[status];
    return (
      <g
        key={n}
        role={onFacetClick ? "button" : "img"}
        tabIndex={onFacetClick ? 0 : undefined}
        aria-label={`Pertemuan ${n}${facet ? `: ${facet.title}` : ""}. ${FACET_STYLE[status].label}`}
        aria-pressed={onFacetClick ? selected === n : undefined}
        className={`group outline-none ${onFacetClick ? "cursor-pointer" : ""}`}
        onClick={() => onFacetClick?.(n)}
        onKeyDown={(event) => press(event, n)}
        onPointerEnter={() => setPointed(n)}
        onPointerLeave={() => setPointed(null)}
        onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible") ? n : null)}
        onBlur={() => setFocused(null)}
      >
        <path d={shape} fill={FACET_STYLE[status].color} />
        {status === "LOCKED" && <path d={shape} fill={`url(#${hatch})`} />}
        <path d={roof ? side.grid : side.brace} fill="none" stroke={ink} strokeOpacity={0.22} strokeWidth={1.2} />
        {celebrate?.includes(n) && <path d={shape} fill="#ffe2b0" className="kilau-sisi" />}
        <path d={shape} fill="#ffffff" className="opacity-0 transition-opacity group-hover:opacity-15" />
        <path d={shape} fill="none" stroke="#16181d" strokeWidth={3} strokeLinejoin="round" />
        <text x={x} y={y - 1} textAnchor="middle" fontSize={18} fontWeight={700} fill={ink} className="tabular-nums select-none">
          {n}
        </text>
        <g transform={`translate(${x} ${y + 11})`}>
          <FacetGlyph status={status} color={ink} />
        </g>
      </g>
    );
  }

  /** Garis tepi digambar di atas semua faset supaya tidak tertutup tetangganya; urutan Tab tetap 1 sampai 16. */
  function renderOutline(n: number | null | undefined, dash?: string) {
    if (!n) return null;
    const shape = n > 8 ? SIDES[(n - 1) % 8].roof : SIDES[(n - 1) % 8].bay;
    return (
      <g fill="none" strokeLinejoin="round" pointerEvents="none">
        <path d={shape} stroke="#ffffff" strokeWidth={9} />
        <path d={shape} stroke="#1d4ed8" strokeWidth={5} strokeDasharray={dash} />
      </g>
    );
  }

  return (
    <div className={`flex flex-col ${className ?? ""}`}>
      <svg viewBox="-200 -200 400 400" role="group" aria-label="Permata 16 pertemuan" className="mx-auto aspect-square min-h-0 w-full max-w-xl shrink">
        <defs>
          <pattern id={hatch} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <path d="M0 0V7" stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3} />
          </pattern>
        </defs>
        {SIDES.map((side, i) => (
          <path key={i} d={side.glass} fill="#f3cfae" stroke="#16181d" strokeWidth={2} strokeLinejoin="round" />
        ))}
        <path d={CROWN_PATH} fill="#fbe6d2" stroke="#16181d" strokeWidth={3} strokeLinejoin="round" />
        <g fill="#8a5a3b" aria-hidden="true">
          <path d="M-18-13h36v3h-36zM-18 1h36v3h-36zM-18 15h36v3h-36z" />
          <path d="M-16-10h4v11h-4zM-3-9h4v10h-4zM8-10h5v11h-5zM-12 5h4v10h-4zM3 6h4v9h-4z" fill="#0f6e56" />
          <path d="M-10-9h4v10h-4zM3-10h3v11H3zM-17 5h3v10h-3zM-5 4h5v11h-5zM11 5h4v10h-4z" fill="#b45309" />
        </g>
        {MEETINGS.map((n) => renderFacet(n, facets.find((facet) => facet.meetingNumber === n)))}
        {renderOutline(selected)}
        {focused !== selected && renderOutline(focused, "8 5")}
      </svg>
      <p className="mt-3 min-h-12 shrink-0 text-center text-base text-ink" aria-hidden="true">
        {shown ? (
          <>
            <span className="font-semibold">Pertemuan {shown.meetingNumber}</span>: {shown.title}
            <span className="block text-sm text-ink-soft">{FACET_STYLE[shown.status].label}</span>
          </>
        ) : (
          <span className="text-ink-soft">Pilih satu faset untuk melihat pertemuannya.</span>
        )}
      </p>
    </div>
  );
}
