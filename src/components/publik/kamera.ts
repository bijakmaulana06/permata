/** Lintasan kamera: satu orbit menerus mengelilingi bangunan. Murni, tanpa DOM. */

export interface Shot {
  /** Derajat mengelilingi bangunan. 0 = dari depan (+Z), naik searah nomor faset. */
  az: number;
  el: number;
  dist: number;
  /** Tinggi titik yang dilihat. */
  look: number;
  /** Letak bangunan di layar, -1..1 dari tengah. */
  x: number;
  y: number;
  explode: number;
  /** 1 = keenam belas sisi melayang lepas, 0 = terpasang. */
  scatter: number;
  /** Cahaya perpustakaan yang keluar lewat kaca. */
  light: number;
  /** Cahaya yang berjalan di sepanjang rangka. */
  bond: number;
  /** Karya yang naik dari mahkota. */
  rise: number;
  /** 0 = siang, 1 = senja. */
  dusk: number;
  /** Kepekatan tirai lembut di sisi kiri dan kanan layar, tempat teks berada. */
  left: number;
  right: number;
}

export interface Keyframe extends Shot {
  id: string;
  /** Susunan untuk layar tegak. Jarak dihitung otomatis bila tidak disebut. */
  narrow?: Partial<Shot>;
}

/** Kelompok faset setiap fase: kolom kaca bawah beserta panel atap di atasnya. */
export const PHASE_FACETS: Record<number, readonly number[]> = {
  1: [1, 9],
  2: [2, 10],
  3: [3, 11],
  4: [4, 5, 12, 13],
  5: [6, 14],
  6: [7, 8, 15, 16],
};

const REST = { scatter: 0, light: 0, bond: 0, rise: 0 };
type KeyframeInput = Omit<Keyframe, keyof typeof REST> & Partial<typeof REST>;

const PHASE_AZIMUTH = [22.5, 67.5, 112.5, 180, 247.5, 315];

const INPUT: readonly KeyframeInput[] = [
  { id: "pembuka", az: -22.5, el: 2, dist: 5.3, look: 0.1, x: 0.46, y: -0.2, explode: 0, dusk: 0, left: 0, right: 0, narrow: { x: 0.12, y: -0.42 } },
  { id: "coba", az: -4, el: 9, dist: 8.5, look: 0.1, x: 0.62, y: 0.57, explode: 0, dusk: 0.06, left: 0.66, right: 0, narrow: { x: 0.45, y: 0.66, dist: 17 } },
  // Makna: bangunan berputar satu kali penuh sambil bagian-bagiannya dijelaskan.
  { id: "makna", az: 40, el: 10, dist: 6.6, look: 0.05, x: 0.42, y: -0.04, scatter: 1, explode: 0, dusk: 0.08, left: 0.74, right: 0, narrow: { x: 0, y: 0.42 } },
  { id: "makna-1", az: 112, el: 12, dist: 5, look: 0, x: 0.44, y: -0.02, explode: 0, dusk: 0.12, left: 0.74, right: 0, narrow: { x: 0, y: 0.42 } },
  { id: "makna-2", az: 192, el: 13, dist: 5.2, look: -0.15, x: 0.44, y: -0.02, light: 1, explode: 0, dusk: 0.5, left: 0.74, right: 0, narrow: { x: 0, y: 0.42 } },
  { id: "makna-3", az: 262, el: 7, dist: 4.6, look: 0, x: 0.44, y: -0.02, bond: 1, light: 0.15, explode: 0, dusk: 0.42, left: 0.74, right: 0, narrow: { x: 0, y: 0.42 } },
  { id: "makna-4", az: 326, el: 4, dist: 7, look: 0.75, x: 0.42, y: -0.02, rise: 1, explode: 0, dusk: 0.2, left: 0.74, right: 0, narrow: { x: 0, y: 0.42 } },
  { id: "landasan", az: 374, el: 12, dist: 5.4, look: 0, x: -0.48, y: -0.06, explode: 0, dusk: 0.12, left: 0, right: 0.72, narrow: { x: 0, y: 0.4 } },
  { id: "landasan-1", az: 380, el: 10, dist: 5.8, look: 1.45, x: -0.46, y: 0, explode: 1, dusk: 0.15, left: 0, right: 0.72, narrow: { x: 0, y: 0.4 } },
  { id: "landasan-2", az: 394, el: 8, dist: 5.8, look: 0.62, x: -0.46, y: 0, explode: 1, dusk: 0.18, left: 0, right: 0.72, narrow: { x: 0, y: 0.4 } },
  { id: "landasan-3", az: 408, el: 14, dist: 5.8, look: -0.2, x: -0.46, y: 0, explode: 1, dusk: 0.22, left: 0, right: 0.72, narrow: { x: 0, y: 0.4 } },
  ...PHASE_AZIMUTH.map(
    (az, i): KeyframeInput => ({
      id: `fase-${i + 1}`,
      az: az + 360,
      el: 9 + (i % 2) * 5,
      dist: 4.5,
      look: 0,
      x: 0.44,
      y: 0.02,
      explode: 0,
      dusk: 0.24 + i * 0.04,
      left: 0.74,
      right: 0,
      narrow: { x: 0, y: 0.46 },
    }),
  ),
  { id: "lembar", az: 708, el: 14, dist: 5.4, look: 0, x: 0.44, y: 0.1, explode: 0, dusk: 0.5, left: 0.5, right: 0, narrow: { x: 0, y: 0.46 } },
  { id: "lembar-akhir", az: 732, el: 6, dist: 5.8, look: 0, x: 0.7, y: -0.1, explode: 0, dusk: 1, left: 0.4, right: 0, narrow: { x: 0.2, y: 0.5 } },
  { id: "perangkat", az: 746, el: 5, dist: 5, look: 0.02, x: 0.54, y: -0.06, explode: 0, dusk: 1, left: 0.5, right: 0, narrow: { x: 0, y: 0.62 } },
  { id: "kesiapan", az: 774, el: 7, dist: 3.9, look: -0.05, x: -0.5, y: -0.04, explode: 0, dusk: 1, left: 0, right: 0.62, narrow: { x: 0, y: 0.62 } },
  { id: "cerita", az: 806, el: 13, dist: 8.5, look: 0, x: 0.5, y: -0.36, explode: 0, dusk: 1, left: 0.4, right: 0, narrow: { x: 0.1, y: -0.5 } },
  { id: "cerita-akhir", az: 816, el: 13, dist: 8.5, look: 0, x: 0.5, y: -0.36, explode: 0, dusk: 1, left: 0.4, right: 0, narrow: { x: 0.1, y: -0.5 } },
  { id: "kutip", az: 844, el: 10, dist: 7, look: 0, x: 0.5, y: -0.2, explode: 0, dusk: 0, left: 0, right: 0, narrow: { x: 0, y: -0.42 } },
  { id: "pintu", az: 877.5, el: 2.5, dist: 4.7, look: 0.12, x: 0.48, y: -0.1, explode: 0, dusk: 0, left: 0, right: 0, narrow: { x: 0, y: -0.42 } },
];
export const KEYFRAMES: readonly Keyframe[] = INPUT.map((key) => ({ ...REST, ...key }));

/** Layar tegak butuh jarak lebih jauh agar seluruh bangunan terlihat. */
export function shotFor(key: Keyframe, aspect: number): Shot {
  if (aspect >= 1) return key;
  return { ...key, dist: key.dist * Math.min(2.1, 0.92 / aspect), left: 0, right: 0, ...key.narrow };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** `at[i]` adalah posisi gulir untuk `shots[i]`, urut naik. */
export function sampleShot(shots: readonly Shot[], at: readonly number[], scroll: number, instant = false): Shot {
  const last = shots.length - 1;
  if (scroll <= at[0]) return shots[0];
  if (scroll >= at[last]) return shots[last];
  let i = 0;
  while (at[i + 1] <= scroll) i += 1;
  const linear = (scroll - at[i]) / (at[i + 1] - at[i]);
  if (instant) return shots[linear < 0.5 ? i : i + 1];
  const t = linear * linear * (3 - 2 * linear);
  const a = shots[i];
  const b = shots[i + 1];
  // Bangunan menyeberang ke sisi lain: redupkan sebentar agar teks yang lewat tetap terbaca.
  const crossing = a.x * b.x < 0 && a.left + a.right + b.left + b.right > 0 ? 4 * t * (1 - t) * 0.85 : 0;
  return {
    az: mix(a.az, b.az, t),
    el: mix(a.el, b.el, t),
    dist: mix(a.dist, b.dist, t),
    look: mix(a.look, b.look, t),
    x: mix(a.x, b.x, t),
    y: mix(a.y, b.y, t),
    explode: mix(a.explode, b.explode, t),
    scatter: mix(a.scatter, b.scatter, t),
    light: mix(a.light, b.light, t),
    bond: mix(a.bond, b.bond, t),
    rise: mix(a.rise, b.rise, t),
    dusk: mix(a.dusk, b.dusk, t),
    left: Math.min(0.9, mix(a.left, b.left, t) + crossing),
    right: Math.min(0.9, mix(a.right, b.right, t) + crossing),
  };
}
