import type { FacetStatus } from "@/lib/pedagogy-rules";

export type { FacetStatus };

/** Satu faset = satu pertemuan. `meetingNumber` 1..16. */
export interface Facet {
  meetingNumber: number;
  title: string;
  status: FacetStatus;
}

export interface PermataViewProps {
  facets: readonly Facet[];
  /** Pertemuan yang sedang dipilih atau disorot. */
  selected?: number | null;
  onFacetClick?: (meetingNumber: number) => void;
  /** Sisi yang baru menyala sejak kunjungan terakhir; dirayakan sekali. */
  celebrate?: readonly number[];
  /** Label hanya muncul saat sisi ditunjuk, bila judul sisi terpilih sudah ada di halaman. */
  hasQuietLabel?: boolean;
  /** Saat dibuka, sisi-sisi mendarat ke tempatnya. Tidak berlaku bila gerak dikurangi. */
  hasIntro?: boolean;
  className?: string;
}

/** Warna status. Dipakai 3D, SVG, dan legenda supaya artinya selalu sama. */
export const FACET_STYLE: Record<FacetStatus, { label: string; color: string }> = {
  LOCKED: { label: "Belum dibuka", color: "#b9bdc1" },
  ACTIVE: { label: "Sedang berjalan", color: "#1d4ed8" },
  COMPLETED: { label: "Selesai", color: "#0f6e56" },
  NEEDS_GUIDANCE: { label: "Perlu bimbingan", color: "#b45309" },
};
