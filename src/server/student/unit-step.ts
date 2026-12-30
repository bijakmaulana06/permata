import { isResolved, type UnitProgress } from "@/lib/pedagogy-rules";

export type UnitStep =
  | { kind: "WATCH" | "ANSWER"; order: number }
  | { kind: "CLOSING" | "READ" | "FORUM" | "DONE"; order: null };

/** Langkah pertama yang belum selesai di sebuah unit, menurut urutan belajar. */
export function nextUnitStep(progress: UnitProgress): UnitStep {
  for (const segment of [...progress.segments].sort((a, b) => a.order - b.order)) {
    if (!segment.watched) return { kind: "WATCH", order: segment.order };
    if (!isResolved(segment.question)) return { kind: "ANSWER", order: segment.order };
  }
  if (progress.segments.length > 0 && !isResolved(progress.closing)) return { kind: "CLOSING", order: null };
  if (!progress.readingsDone) return { kind: "READ", order: null };
  if (!progress.forumQuestionSent) return { kind: "FORUM", order: null };
  return { kind: "DONE", order: null };
}

export const STEP_HASH: Record<UnitStep["kind"], string> = {
  WATCH: "",
  ANSWER: "",
  CLOSING: "",
  READ: "#bacaan",
  FORUM: "#forum",
  DONE: "",
};
