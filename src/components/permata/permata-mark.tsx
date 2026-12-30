/** Lambang Permata, siluet bangunan kristal. Dipakai di header dan footer. */
export function PermataMark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M10 5h12l7 8H3z" fill="var(--color-mark, #16181d)" />
      <path d="M3 13h26l-7 14H10z" fill="#f2b84b" />
      <path d="M10 5l6 8 6-8M3 13l7 14 6-14 6 14 7-14" fill="none" stroke="#faf8f5" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
