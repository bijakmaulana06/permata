/** Warna langit dari siang ke senja. Dipakai latar CSS dan kabut adegan, sehingga keduanya menyatu. */
type Rgb = readonly [number, number, number];

const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16)) as unknown as Rgb;

const STOPS = [
  { at: 0, top: hex("#cfdfe8"), middle: hex("#eaf0f0"), low: hex("#faf8f5") },
  { at: 0.5, top: hex("#d3dcdc"), middle: hex("#f3e9d8"), low: hex("#fbe3c0") },
  { at: 1, top: hex("#18222f"), middle: hex("#243340"), low: hex("#37424c") },
];

export interface Sky {
  top: Rgb;
  middle: Rgb;
  low: Rgb;
}

const blend = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i] - v) * t) as unknown as Rgb;

export function skyAt(dusk: number): Sky {
  const d = Math.min(1, Math.max(0, dusk));
  const i = d < STOPS[1].at ? 0 : 1;
  const a = STOPS[i];
  const b = STOPS[i + 1];
  const t = (d - a.at) / (b.at - a.at);
  return { top: blend(a.top, b.top, t), middle: blend(a.middle, b.middle, t), low: blend(a.low, b.low, t) };
}

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(" ")})`;

export function skyCss({ top, middle, low }: Sky): string {
  return `linear-gradient(180deg, ${css(top)} 0%, ${css(middle)} 42%, ${css(low)} 78%)`;
}
