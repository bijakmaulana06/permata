/** Bentuk draf materi dan pemeriksaannya. Murni, dipakai editor dan server. */
import { z } from "zod";
import {
  findMaterialIssues,
  mergeWithNext,
  splitSegment,
  type MaterialIssue,
  type SegmentMarker,
} from "@/lib/pedagogy-rules";

const existingId = z.string().min(1).max(64).nullable();

export const optionDraftSchema = z.object({
  id: existingId,
  label: z.string().trim().max(400),
  isCorrect: z.boolean(),
  feedback: z.string().trim().max(800),
});
export const questionDraftSchema = z.object({
  id: existingId,
  prompt: z.string().trim().max(800),
  options: z.array(optionDraftSchema).min(2).max(6),
});
export const segmentDraftSchema = z.object({
  id: existingId,
  title: z.string().trim().min(1).max(160),
  startSec: z.number().int().min(0),
  endSec: z.number().int().positive(),
  transcript: z.array(z.string().trim().min(1).max(2000)).max(200),
  question: questionDraftSchema,
});
export const readingDraftSchema = z.object({
  id: existingId,
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(30_000),
  discussionQuestion: z.string().trim().max(600),
  references: z.string().trim().max(1500),
});
export const VIDEO_SOURCES = ["YOUTUBE", "MP4", "HLS", "CAPTION_BOARD"] as const;
export type VideoSource = (typeof VIDEO_SOURCES)[number];

export const materialDraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000),
  fieldTask: z.string().trim().max(1500),
  source: z.enum(VIDEO_SOURCES),
  url: z.string().trim().max(2000),
  durationSec: z.number().int().min(30).max(4 * 3600),
  maxSegmentSec: z.number().int().min(60).max(900),
  segments: z.array(segmentDraftSchema).min(1).max(40),
  closing: questionDraftSchema,
  readings: z.array(readingDraftSchema).max(12),
});

export type OptionDraft = z.infer<typeof optionDraftSchema>;
export type QuestionDraft = z.infer<typeof questionDraftSchema>;
export type SegmentDraft = z.infer<typeof segmentDraftSchema>;
export type ReadingDraft = z.infer<typeof readingDraftSchema>;
export type MaterialDraftInput = z.infer<typeof materialDraftSchema>;

export const emptyQuestion = (): QuestionDraft => ({
  id: null,
  prompt: "",
  options: [0, 1, 2].map((i) => ({ id: null, label: "", isCorrect: i === 0, feedback: "" })),
});

const filled = (value: string) => value.trim().length > 0;

/** Soal lengkap: pertanyaan, dua pilihan atau lebih, tepat satu kunci, umpan balik untuk setiap pilihan. */
export function isQuestionComplete(question: QuestionDraft): boolean {
  return (
    filled(question.prompt) &&
    question.options.length >= 2 &&
    question.options.filter((option) => option.isCorrect).length === 1 &&
    question.options.every((option) => filled(option.label) && filled(option.feedback))
  );
}

/** Soal yang belum disentuh sama sekali tidak perlu disimpan. */
export function isQuestionBlank(question: QuestionDraft): boolean {
  return !filled(question.prompt) && question.options.every((o) => !filled(o.label) && !filled(o.feedback));
}

const YOUTUBE_ID = /^[\w-]{11}$/;

/** Id 11 karakter dari berbagai bentuk tautan YouTube, atau null. */
export function extractYouTubeId(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  const path = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined;
  if (host === "youtu.be") id = path[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id = ["embed", "shorts", "live", "v"].includes(path[0]) ? path[1] : path[0] === "watch" ? url.searchParams.get("v") : null;
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** Alamat video yang disimpan, atau null bila tidak dapat dipakai. YouTube disimpan dalam satu bentuk baku. */
export function normalizeVideoUrl(source: VideoSource, raw: string): string | null {
  if (source === "CAPTION_BOARD") return null;
  if (source === "YOUTUBE") {
    const id = extractYouTubeId(raw);
    return id && `https://www.youtube.com/watch?v=${id}`;
  }
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    if (source === "HLS" && !url.pathname.toLowerCase().endsWith(".m3u8")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export type DraftIssue = MaterialIssue | "VIDEO_URL" | "TRANSCRIPT_MISSING";

export const ISSUE_LABEL: Record<DraftIssue, string> = {
  VIDEO_URL: "Alamat video sah dan memakai https",
  VIDEO_DURATION: "Panjang video 8 sampai 12 menit",
  SEGMENTS_NOT_CONTIGUOUS: "Segmen bersambung dari awal sampai akhir video",
  SEGMENT_TOO_LONG: "Tidak ada segmen yang melebihi panjang maksimum",
  SEGMENT_WITHOUT_QUESTION: "Setiap segmen punya satu soal lengkap",
  CLOSING_QUESTION_MISSING: "Soal penutup lengkap",
  READING_MISSING: "Sedikitnya satu bacaan tersedia",
  TRANSCRIPT_MISSING: "Papan teks punya transkrip di setiap segmen",
};
export const ISSUE_ORDER = Object.keys(ISSUE_LABEL) as DraftIssue[];

export function findDraftIssues(draft: MaterialDraftInput): DraftIssue[] {
  const issues: DraftIssue[] = findMaterialIssues({
    durationSec: draft.durationSec,
    maxSegmentSec: draft.maxSegmentSec,
    segments: draft.segments.map(toMarker),
    hasClosingQuestion: isQuestionComplete(draft.closing),
    readingCount: draft.readings.filter((reading) => filled(reading.title) && filled(reading.body)).length,
  });
  if (draft.source === "CAPTION_BOARD") {
    if (draft.segments.some((segment) => segment.transcript.length === 0)) issues.push("TRANSCRIPT_MISSING");
  } else if (!normalizeVideoUrl(draft.source, draft.url)) issues.push("VIDEO_URL");
  return issues;
}

const toMarker = (segment: SegmentDraft): SegmentMarker => ({
  startSec: segment.startSec,
  endSec: segment.endSec,
  title: segment.title,
  hasQuestion: isQuestionComplete(segment.question),
});

/** Membagi satu segmen. Potongan pertama menyimpan id dan soalnya; transkrip dibagi menurut waktu. */
export function splitDraft(segments: readonly SegmentDraft[], index: number, atSec?: number): SegmentDraft[] {
  const target = segments[index];
  const markers = splitSegment(segments.map(toMarker), index, atSec);
  const [first, second] = [markers[index], markers[index + 1]];
  const lines = target.transcript;
  const share = (first.endSec - first.startSec) / (target.endSec - target.startSec);
  const cut = lines.length < 2 ? lines.length : Math.min(lines.length - 1, Math.max(1, Math.round(lines.length * share)));
  return [
    ...segments.slice(0, index),
    { ...target, endSec: first.endSec, transcript: lines.slice(0, cut) },
    {
      id: null,
      title: second.title.slice(0, 160),
      startSec: second.startSec,
      endSec: second.endSec,
      transcript: lines.slice(cut),
      question: emptyQuestion(),
    },
    ...segments.slice(index + 1),
  ];
}

/** Menggabungkan segmen dengan berikutnya. Soal pertama dipakai; soal kedua hanya bila yang pertama kosong. */
export function mergeDraft(segments: readonly SegmentDraft[], index: number): SegmentDraft[] {
  const [current, next] = [segments[index], segments[index + 1]];
  const merged = mergeWithNext(segments.map(toMarker), index)[index];
  return [
    ...segments.slice(0, index),
    {
      ...current,
      endSec: merged.endSec,
      transcript: [...current.transcript, ...next.transcript],
      question: isQuestionBlank(current.question) ? next.question : current.question,
    },
    ...segments.slice(index + 2),
  ];
}

/** Membagi rata video ke segmen yang ada. Dipakai setelah panjang video berubah. */
export function spreadEvenly(segments: readonly SegmentDraft[], durationSec: number): SegmentDraft[] {
  const at = (i: number) => Math.round((durationSec * i) / segments.length);
  return segments.map((segment, i) => ({ ...segment, startSec: at(i), endSec: at(i + 1) }));
}

export interface WatchedRange {
  startSec: number;
  endSec: number;
  completedAt: Date | null;
}

/**
 * Memindahkan tontonan ke segmen baru menurut waktu video, bukan nomor segmen.
 * Bagian yang sudah ditonton tidak pernah diminta diputar ulang.
 */
export function carryWatch(
  ranges: readonly WatchedRange[],
  segment: { startSec: number; endSec: number },
  now: Date,
): { maxWatchedSec: number; completedAt: Date | null } {
  let reach = segment.startSec;
  let completedAt: Date | null = null;
  for (const range of ranges.toSorted((a, b) => a.startSec - b.startSec)) {
    if (range.startSec > reach || range.endSec <= reach || reach >= segment.endSec) continue;
    reach = range.endSec;
    if (range.completedAt && (!completedAt || range.completedAt > completedAt)) completedAt = range.completedAt;
  }
  const isDone = reach >= segment.endSec;
  return {
    maxWatchedSec: Math.min(reach, segment.endSec) - segment.startSec,
    completedAt: isDone ? (completedAt ?? now) : null,
  };
}
