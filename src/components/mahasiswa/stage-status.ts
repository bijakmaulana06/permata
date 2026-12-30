import type { SkillView } from "@/server/student/portfolio";

const STATUS_TEXT = {
  WAITING_LECTURER: "Menunggu dosen",
  WAITING_PEER: "Menunggu sejawat",
  PROVISIONAL: "Sementara, menunggu sejawat lain",
  FINAL: "Skor akhir",
} as const;
export const stageStatus = (stage: SkillView["stages"][number]) => (stage.status ? STATUS_TEXT[stage.status] : "Belum dinilai");
