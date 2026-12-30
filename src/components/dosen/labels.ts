import type { SkillResultStatus, WorkStatus } from "@/lib/pedagogy-rules";
import type { Tone } from "./ui";

export const WORK_STATUS: Record<WorkStatus, { tone: Tone; label: string }> = {
  DRAFT: { tone: "idle", label: "Sedang dikerjakan" },
  SUBMITTED: { tone: "active", label: "Menunggu penilaian" },
  REVISION_REQUESTED: { tone: "warn", label: "Tertahan, perlu perbaikan" },
  EMERGENCY_REVISION: { tone: "warn", label: "Wajib Revisi Darurat" },
  PASSED: { tone: "done", label: "Boleh lanjut" },
};

export const RESULT_STATUS: Record<SkillResultStatus, string> = {
  WAITING_LECTURER: "Menunggu Dosen",
  WAITING_PEER: "Menunggu Sejawat",
  PROVISIONAL: "Sementara",
  FINAL: "Final",
};

export const EDIT_FIELD: Record<string, string> = {
  tpackContent: "Alasan isi",
  tpackPedagogy: "Alasan cara mengajar",
  tpackTechnology: "Alasan teknologi",
  externalUrl: "Tautan produk",
};

/** Tautan dari pengguna hanya dibuka bila memakai http atau https. */
export const safeUrl = (url: string | null) => (url && /^https?:\/\//i.test(url) ? url : null);
