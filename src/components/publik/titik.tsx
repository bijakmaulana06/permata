/** Titik henti kamera: saat posisi gulir mencapai titik ini, kamera tiba di susunan `id`. */
export function CameraPoint({ id, top = "0" }: { id: string; top?: string }) {
  return <span data-kamera={id} aria-hidden="true" className="pointer-events-none absolute left-0 h-0 w-0" style={{ top }} />;
}
