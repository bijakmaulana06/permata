import { KEYFRAMES, type Shot } from "./kamera";

/**
 * Keadaan bersama antara halaman (DOM) dan adegan 3D. Nilai yang berubah tiap
 * frame dibaca langsung; `phase`, `point`, dan `covered` memicu render lewat `subscribe`.
 */
export const world = {
  shot: KEYFRAMES[0] as Shot,
  /** Fase sintaks yang sedang tampil, atau 0 di luar bagian sintaks. */
  phase: 0,
  /** Titik kamera terdekat dari posisi gulir, dan urutannya. */
  point: KEYFRAMES[0].id,
  pointIndex: 0,
  indexOf: (id: string) => KEYFRAMES.findIndex((key) => key.id === id),
  /** Lembar putih menutup layar, sehingga adegan tidak perlu digambar. */
  covered: false,
  /** Judul pembuka atau penutup sedang tampil di belakang kanvas. */
  titleBehind: true,
  /** Batu pijakan yang menyala, satu untuk setiap segmen yang tuntas. */
  litStones: 0,
  /** 0..1, bagian daftar kesiapan yang sudah dicentang. */
  readiness: 0,
  scrollTo: ((y: number) => window.scrollTo({ top: y })) as (y: number) => void,
  setLocked: (() => {}) as (locked: boolean) => void,
  /** Diisi adegan 3D pada mode gerak minimal, untuk menggambar satu frame. */
  redraw: () => {},
};

const listeners = new Set<() => void>();

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function setWorld(change: Partial<Pick<typeof world, "phase" | "covered" | "point" | "pointIndex">>) {
  if (Object.entries(change).every(([key, value]) => world[key as "phase"] === value)) return;
  Object.assign(world, change);
  listeners.forEach((listener) => listener());
}
