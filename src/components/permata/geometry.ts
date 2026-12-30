/**
 * Ukuran gedung. Harus sama dengan `assets-src/build_permata.py`.
 * Sabuk (girdle) berjari-jari 1 di y = 0; sudut segi delapan ada di sudut 0, 45, 90, ... dari +Z.
 */
export const GIRDLE_RADIUS = 1;
export const CROWN_RADIUS = 0.62;
export const BASE_RADIUS = 0.6;
export const CROWN_Y = 0.48;
export const BASE_Y = -0.66;

const APOTHEM = Math.cos(Math.PI / 8);

/** Arah hadap faset, dalam radian dari +Z menuju +X. */
export function facetAngle(meetingNumber: number): number {
  return (((meetingNumber - 1) % 8) + 0.5) * (Math.PI / 4);
}

/**
 * Titik pusat faset pada permata berjari-jari 1 dengan sumbu Y ke atas.
 * Pertemuan 1..8 = bidang kaca bawah, 9..16 = panel atap, berurutan mengelilingi bangunan.
 */
export function facetAnchor(meetingNumber: number): [number, number, number] {
  const roof = meetingNumber > 8;
  const angle = facetAngle(meetingNumber);
  const radius = APOTHEM * (roof ? (2 * GIRDLE_RADIUS + CROWN_RADIUS) / 3 : (GIRDLE_RADIUS + BASE_RADIUS) / 2);
  return [Math.sin(angle) * radius, roof ? CROWN_Y / 3 : BASE_Y / 2, Math.cos(angle) * radius];
}

/** Titik untuk label: di atas mahkota bagi panel atap, di kaki dinding bagi kaca bawah. */
export function facetLabelPoint(meetingNumber: number): [number, number, number] {
  const roof = meetingNumber > 8;
  const angle = facetAngle(meetingNumber);
  const radius = APOTHEM * (roof ? CROWN_RADIUS : BASE_RADIUS);
  return [Math.sin(angle) * radius, roof ? CROWN_Y : BASE_Y, Math.cos(angle) * radius];
}
