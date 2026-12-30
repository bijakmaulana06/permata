/** Kendali yang sama untuk semua sumber. Waktu dihitung dari awal segmen, dalam detik. */
export interface Engine {
  play(): void;
  pause(): void;
  seek(seconds: number): void;
  time(): number;
}

export interface SurfaceProps {
  startSec: number;
  endSec: number;
  /** Posisi awal di dalam segmen. */
  initialSec: number;
  onReady: (engine: Engine) => void;
  onPlayingChange: (isPlaying: boolean) => void;
  onError: (message: string) => void;
}
