/** Ilustrasi papan contoh. `step` mengikuti kalimat yang sedang tampil (0 sampai 2). */
const EMERALD = "var(--color-emerald)";
const INK = "var(--color-ink)";
const PALE = "#efeae1";

function Square({ x, y, size, filled, cuts = 4, opacity = 1 }: { x: number; y: number; size: number; filled: number; cuts?: 1 | 2 | 4; opacity?: number }) {
  const half = size / 2;
  const cells =
    cuts === 4
      ? [[0, 0, half, half], [half, 0, half, half], [0, half, half, half], [half, half, half, half]]
      : cuts === 2
        ? [[0, 0, half, size], [half, 0, half, size]]
        : [[0, 0, size, size]];
  return (
    <g transform={`translate(${x} ${y})`} style={{ opacity, transition: "opacity 400ms" }}>
      {cells.map(([cx, cy, w, h], i) => (
        <rect key={i} x={cx} y={cy} width={w} height={h} fill={i < filled ? EMERALD : PALE} stroke={INK} strokeWidth="2" />
      ))}
    </g>
  );
}

function Uneven({ x, y, size, opacity }: { x: number; y: number; size: number; opacity: number }) {
  return (
    <g transform={`translate(${x} ${y})`} style={{ opacity, transition: "opacity 400ms" }}>
      <rect width={size} height={size} fill={PALE} stroke={INK} strokeWidth="2" />
      <path d={`M${size * 0.68} 0V${size}M0 ${size * 0.72}H${size}`} stroke={INK} strokeWidth="2" />
      <rect x={size * 0.68} y={size * 0.72} width={size * 0.32} height={size * 0.28} fill="var(--color-amber)" stroke={INK} strokeWidth="2" />
    </g>
  );
}

const label = { fill: INK, fontSize: 34, fontWeight: 700, textAnchor: "middle" as const };

const SCENES: { alt: string; draw: (step: number) => React.ReactNode }[] = [
  {
    alt: "Persegi yang terbagi empat sama besar di sebelah persegi yang bagiannya tidak sama besar.",
    draw: (step) => (
      <>
        <Square x={30} y={40} size={130} filled={1} />
        <Uneven x={200} y={40} size={130} opacity={step >= 1 ? 1 : 0.12} />
      </>
    ),
  },
  {
    alt: "Kertas lipat, gambar lipatan, lalu lambang satu per empat.",
    draw: (step) => (
      <>
        <g>
          <path d="M20 62l78-18v112l-78 18z" fill="#fff" stroke={INK} strokeWidth="2" />
          <path d="M59 53v112M20 118l78-18" stroke={INK} strokeWidth="2" strokeDasharray="5 5" />
        </g>
        <Square x={138} y={62} size={92} filled={1} opacity={step >= 1 ? 1 : 0.12} />
        <g style={{ opacity: step >= 2 ? 1 : 0.12, transition: "opacity 400ms" }}>
          <text x={300} y={98} {...label}>1</text>
          <path d="M280 110h40" stroke={INK} strokeWidth="3" />
          <text x={300} y={144} {...label}>4</text>
        </g>
      </>
    ),
  },
  {
    alt: "Dua kertas sama besar: seperempat bagian terlihat lebih kecil daripada setengah bagian.",
    draw: (step) => (
      <>
        <Square x={30} y={34} size={120} filled={1} />
        <Square x={210} y={34} size={120} filled={1} cuts={2} opacity={step >= 1 ? 1 : 0.12} />
        <text x={90} y={194} {...label} fontSize={26}>1/4</text>
        <text x={270} y={194} {...label} fontSize={26} style={{ opacity: step >= 1 ? 1 : 0.12 }}>1/2</text>
      </>
    ),
  },
  {
    alt: "Seperempat diwarnai pada sebuah persegi dan sebuah lingkaran.",
    draw: (step) => (
      <>
        <Square x={30} y={40} size={130} filled={1} />
        <g transform="translate(265 105)" style={{ opacity: step >= 1 ? 1 : 0.12, transition: "opacity 400ms" }}>
          <circle r="66" fill={PALE} stroke={INK} strokeWidth="2" />
          <path d="M0 0V-66A66 66 0 0 1 66 0Z" fill={EMERALD} style={{ opacity: step >= 2 ? 1 : 0, transition: "opacity 400ms" }} />
          <path d="M0-66V66M-66 0H66" stroke={INK} strokeWidth="2" />
        </g>
      </>
    ),
  },
];

export function FractionFigure({ scene, step }: { scene: number; step: number }) {
  const { alt, draw } = SCENES[scene];
  return (
    <svg viewBox="0 0 360 210" role="img" aria-label={alt} className="h-auto max-h-40 w-full max-w-90">
      {draw(step)}
    </svg>
  );
}
