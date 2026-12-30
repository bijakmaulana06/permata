import { facetAngle } from "./geometry";

/** Rumus gerak faset. Murni, tanpa Three.js, supaya dapat diuji. */

const FLIGHT = 0.3;
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

/**
 * Jarak faset dari tempatnya, 0..1. Saat `scatter` turun dari 1 ke 0, sisi mendarat
 * berurutan: pertemuan 1 lebih dulu, pertemuan 16 paling akhir.
 */
export function facetDrift(meetingNumber: number, scatter: number): number {
  const landing = (1 - FLIGHT) * (1 - (meetingNumber - 1) / 15);
  return smooth(clamp01((scatter - landing) / FLIGHT));
}

/** Kilau singkat tepat sebelum faset terpasang. */
export function landingFlash(drift: number): number {
  return drift <= 0 ? 0 : Math.exp(-(((drift - 0.08) / 0.1) ** 2));
}

/** Arah keluar dari bangunan; panel atap juga naik. */
export function facetOutward(meetingNumber: number): [number, number, number] {
  const angle = facetAngle(meetingNumber);
  return meetingNumber > 8 ? [Math.sin(angle) * 0.62, 0.78, Math.cos(angle) * 0.62] : [Math.sin(angle) * 0.95, -0.3, Math.cos(angle) * 0.95];
}

/** Terang tiap faset saat kilau berjalan mengelilingi bangunan dari pertemuan 1 ke 16. */
export function sweepAt(meetingNumber: number, position: number): number {
  return Math.exp(-(((meetingNumber - 1 - position) / 1.1) ** 2));
}
