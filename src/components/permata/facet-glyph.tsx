import type { FacetStatus } from "./types";

/** Penanda status selain warna. Kotak gambar 16 x 16 berpusat di (0, 0). */
export function FacetGlyph({ status, color = "currentColor" }: { status: FacetStatus; color?: string }) {
  const stroke = { fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  switch (status) {
    case "LOCKED":
      return (
        <g aria-hidden="true">
          <rect x="-5" y="-1" width="10" height="7.5" rx="1.5" fill={color} />
          <path d="M-3-1v-2.5a3 3 0 0 1 6 0V-1" {...stroke} strokeWidth={1.8} />
        </g>
      );
    case "ACTIVE":
      return <path aria-hidden="true" d="M-3.5-5.5 5.5 0l-9 5.5z" fill={color} />;
    case "COMPLETED":
      return <path aria-hidden="true" d="M-5.5.5-1.5 4.5 5.5-4" {...stroke} strokeWidth={2.4} />;
    case "NEEDS_GUIDANCE":
      return (
        <g aria-hidden="true">
          <path d="M0-6v6.5" {...stroke} strokeWidth={2.6} />
          <circle cy="5" r="1.6" fill={color} />
        </g>
      );
  }
}
