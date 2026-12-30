/**
 * Mesin tiga aturan Model Permata.
 *
 * Modul murni: tanpa database, tanpa jam sistem, tanpa keadaan global. Setiap
 * Server Action dan Route Handler wajib memanggil modul ini sebelum menulis
 * data. Tampilan boleh memakainya untuk pratinjau, tetapi keputusan yang
 * berlaku selalu yang dihitung di server.
 */

export type Score = 1 | 2 | 3 | 4;

export function isScore(value: unknown): value is Score {
  return value === 1 || value === 2 || value === 3 || value === 4;
}

function assertScores(scores: readonly number[], label: string): asserts scores is readonly Score[] {
  if (!scores.every(isScore)) {
    throw new RangeError(`${label}: setiap skor harus bilangan bulat 1 sampai 4.`);
  }
}

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

function mean(values: readonly number[]): number {
  if (values.length === 0) throw new RangeError("Rata-rata memerlukan sedikitnya satu nilai.");
  return sum(values) / values.length;
}

/** Pembulatan dua desimal, setengah ke atas, tahan galat biner (2,675 → 2,68). */
export function round2(value: number): number {
  return Math.round(value * 100 + 1e-6) / 100;
}

// ───────────────────────── Aturan 1: segmen video dan status Siap ─────────────────────────

export const MAX_QUIZ_ATTEMPTS = 3;
export const VIDEO_MIN_SEC = 8 * 60;
export const VIDEO_MAX_SEC = 12 * 60;
export const OPENING_PLAN_MINUTES = 15;

export type QuestionStatus = "OPEN" | "PASSED" | "NEEDS_GUIDANCE";

export interface AttemptState {
  attempts: number;
  status: QuestionStatus;
}

export interface AttemptOutcome extends AttemptState {
  attemptsLeft: number;
  /** Segmen berikutnya terbuka karena benar, atau karena batas 3x tercapai. */
  opensNext: boolean;
}

export const NO_ATTEMPT: AttemptState = { attempts: 0, status: "OPEN" };

export function isResolved(status: QuestionStatus): boolean {
  return status !== "OPEN";
}

export function applyAttempt(state: AttemptState, isCorrect: boolean): AttemptOutcome {
  if (isResolved(state.status)) throw new Error("Soal ini sudah selesai dan tidak menerima jawaban baru.");
  if (state.attempts >= MAX_QUIZ_ATTEMPTS) throw new Error("Batas tiga percobaan sudah tercapai.");

  const attempts = state.attempts + 1;
  const status: QuestionStatus = isCorrect
    ? "PASSED"
    : attempts >= MAX_QUIZ_ATTEMPTS
      ? "NEEDS_GUIDANCE"
      : "OPEN";

  return {
    attempts,
    status,
    attemptsLeft: isResolved(status) ? 0 : MAX_QUIZ_ATTEMPTS - attempts,
    opensNext: isResolved(status),
  };
}

export interface SegmentProgress {
  /** Nomor segmen, mulai dari 1. */
  order: number;
  watched: boolean;
  question: QuestionStatus;
}

export interface UnitProgress {
  segments: readonly SegmentProgress[];
  closing: QuestionStatus;
  readingsDone: boolean;
  forumQuestionSent: boolean;
}

const byOrder = <T extends { order: number }>(items: readonly T[]) => [...items].sort((a, b) => a.order - b.order);

const segmentDone = (segment: SegmentProgress) => segment.watched && isResolved(segment.question);

/** Sebuah segmen boleh diputar bila seluruh segmen sebelumnya tuntas. */
export function canPlaySegment(segments: readonly SegmentProgress[], order: number): boolean {
  if (!segments.some((segment) => segment.order === order)) return false;
  return segments.filter((segment) => segment.order < order).every(segmentDone);
}

/** Soal segmen baru boleh dijawab setelah segmennya selesai diputar. */
export function canAnswerSegment(segments: readonly SegmentProgress[], order: number): boolean {
  const segment = segments.find((item) => item.order === order);
  return (
    segment !== undefined &&
    segment.watched &&
    !isResolved(segment.question) &&
    canPlaySegment(segments, order)
  );
}

export function canAnswerClosing(progress: Pick<UnitProgress, "segments" | "closing">): boolean {
  return progress.segments.length > 0 && progress.segments.every(segmentDone) && !isResolved(progress.closing);
}

export type ReadinessRequirement = "VIDEO" | "QUIZ" | "READING" | "FORUM";

export interface Readiness {
  isReady: boolean;
  missing: ReadinessRequirement[];
  reinforcementSegments: number[];
  closingNeedsGuidance: boolean;
  needsReinforcement: boolean;
  label: string;
}

/**
 * Status Siap menuntut video, kuis, bacaan, dan satu pertanyaan forum.
 * Segmen yang terbuka lewat batas 3x tetap dihitung tuntas, dengan sub-status.
 */
export function evaluateReadiness(progress: UnitProgress): Readiness {
  const segments = byOrder(progress.segments);
  const missing: ReadinessRequirement[] = [];

  if (segments.length === 0 || !segments.every((segment) => segment.watched)) missing.push("VIDEO");
  if (
    segments.length === 0 ||
    !segments.every((segment) => isResolved(segment.question)) ||
    !isResolved(progress.closing)
  ) {
    missing.push("QUIZ");
  }
  if (!progress.readingsDone) missing.push("READING");
  if (!progress.forumQuestionSent) missing.push("FORUM");

  const isReady = missing.length === 0;
  const reinforcementSegments = segments
    .filter((segment) => segment.question === "NEEDS_GUIDANCE")
    .map((segment) => segment.order);
  const closingNeedsGuidance = progress.closing === "NEEDS_GUIDANCE";

  return {
    isReady,
    missing,
    reinforcementSegments,
    closingNeedsGuidance,
    needsReinforcement: reinforcementSegments.length > 0 || closingNeedsGuidance,
    label: readinessLabel(isReady, reinforcementSegments, closingNeedsGuidance),
  };
}

function joinIndonesian(items: readonly (string | number)[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, dan ${items[items.length - 1]}`;
}

export function readinessLabel(
  isReady: boolean,
  reinforcementSegments: readonly number[],
  closingNeedsGuidance: boolean,
): string {
  if (!isReady) return "Belum Siap";
  const topics: string[] = [];
  if (reinforcementSegments.length > 0) topics.push(`Segmen ${joinIndonesian(reinforcementSegments)}`);
  if (closingNeedsGuidance) topics.push("Soal Penutup");
  return topics.length > 0 ? `Siap — Perlu Penguatan ${joinIndonesian(topics)}` : "Siap";
}

export interface QuestionStats {
  questionId: string;
  prompt: string;
  /** Mahasiswa yang sudah mencoba soal ini sedikitnya sekali. */
  answered: number;
  /** Mahasiswa yang gagal pada ketiga percobaan. */
  failedAllAttempts: number;
  /** Mahasiswa yang keliru pada percobaan pertama. */
  wrongFirstAttempt: number;
}

/** Soal dengan kegagalan tertinggi menjadi usulan 15 menit pembuka. */
export function recommendOpeningQuestions(stats: readonly QuestionStats[], limit = 3): QuestionStats[] {
  const rate = (count: number, item: QuestionStats) => count / item.answered;
  return stats
    .filter((item) => item.answered > 0 && (item.failedAllAttempts > 0 || item.wrongFirstAttempt > 0))
    .sort(
      (a, b) =>
        rate(b.failedAllAttempts, b) - rate(a.failedAllAttempts, a) ||
        rate(b.wrongFirstAttempt, b) - rate(a.wrongFirstAttempt, a) ||
        a.questionId.localeCompare(b.questionId),
    )
    .slice(0, limit);
}

// Pemotong segmen non-destruktif: hanya penanda waktu yang berubah.

export interface SegmentMarker {
  startSec: number;
  endSec: number;
  title: string;
  hasQuestion: boolean;
}

export const MIN_SEGMENT_SEC = 15;

export function splitSegment(
  segments: readonly SegmentMarker[],
  index: number,
  atSec?: number,
): SegmentMarker[] {
  const target = segments[index];
  if (!target) throw new RangeError("Segmen tidak ditemukan.");
  const cut = atSec ?? Math.round((target.startSec + target.endSec) / 2);
  if (cut - target.startSec < MIN_SEGMENT_SEC || target.endSec - cut < MIN_SEGMENT_SEC) {
    throw new RangeError(`Setiap potongan harus sedikitnya ${MIN_SEGMENT_SEC} detik.`);
  }
  return [
    ...segments.slice(0, index),
    { ...target, endSec: cut },
    { startSec: cut, endSec: target.endSec, title: `${target.title} (lanjutan)`, hasQuestion: false },
    ...segments.slice(index + 1),
  ];
}

export function mergeWithNext(segments: readonly SegmentMarker[], index: number): SegmentMarker[] {
  const current = segments[index];
  const next = segments[index + 1];
  if (!current || !next) throw new RangeError("Tidak ada segmen berikutnya untuk digabung.");
  return [
    ...segments.slice(0, index),
    { ...current, endSec: next.endSec, hasQuestion: current.hasQuestion || next.hasQuestion },
    ...segments.slice(index + 2),
  ];
}

/** Jumlah soal selalu mengikuti N segmen ditambah satu soal penutup. */
export function requiredQuestionCount(segmentCount: number): number {
  return segmentCount + 1;
}

export type MaterialIssue =
  | "VIDEO_DURATION"
  | "SEGMENTS_NOT_CONTIGUOUS"
  | "SEGMENT_TOO_LONG"
  | "SEGMENT_WITHOUT_QUESTION"
  | "CLOSING_QUESTION_MISSING"
  | "READING_MISSING";

export interface MaterialDraft {
  durationSec: number;
  maxSegmentSec: number;
  segments: readonly SegmentMarker[];
  hasClosingQuestion: boolean;
  readingCount: number;
}

/** Materi hanya boleh dibagikan ke kelas bila daftar ini kosong. */
export function findMaterialIssues(draft: MaterialDraft): MaterialIssue[] {
  const issues: MaterialIssue[] = [];
  const { segments } = draft;

  if (draft.durationSec < VIDEO_MIN_SEC || draft.durationSec > VIDEO_MAX_SEC) issues.push("VIDEO_DURATION");

  const contiguous =
    segments.length > 0 &&
    segments[0].startSec === 0 &&
    segments[segments.length - 1].endSec === draft.durationSec &&
    segments.every(
      (segment, i) => segment.endSec > segment.startSec && (i === 0 || segment.startSec === segments[i - 1].endSec),
    );
  if (!contiguous) issues.push("SEGMENTS_NOT_CONTIGUOUS");
  if (segments.some((segment) => segment.endSec - segment.startSec > draft.maxSegmentSec)) {
    issues.push("SEGMENT_TOO_LONG");
  }
  if (segments.some((segment) => !segment.hasQuestion)) issues.push("SEGMENT_WITHOUT_QUESTION");
  if (!draft.hasClosingQuestion) issues.push("CLOSING_QUESTION_MISSING");
  if (draft.readingCount < 1) issues.push("READING_MISSING");
  return issues;
}

export type FacetStatus = "LOCKED" | "ACTIVE" | "COMPLETED" | "NEEDS_GUIDANCE";

/** Warna faset Permata: satu faset untuk satu pertemuan. */
export function facetStatus(input: {
  isOpen: boolean;
  isComplete: boolean;
  needsReinforcement: boolean;
}): FacetStatus {
  if (!input.isOpen) return "LOCKED";
  if (!input.isComplete) return "ACTIVE";
  return input.needsReinforcement ? "NEEDS_GUIDANCE" : "COMPLETED";
}

// ───────────────────────── Aturan 2: keterampilan 4C ─────────────────────────

export const LECTURER_WEIGHT = 0.6;
export const PEER_WEIGHT = 0.4;
export const INDICATORS_PER_SKILL = 5;
export const CLASS_MASTERY_PERCENT = 75;

export const STAGE_TARGETS = { 1: 2.0, 2: 2.5, 3: 3.0, 4: 3.0 } as const;
export type StageNumber = keyof typeof STAGE_TARGETS;

export type SkillResultStatus = "WAITING_LECTURER" | "WAITING_PEER" | "PROVISIONAL" | "FINAL";

export interface SkillScoreInput {
  /** Lima skor indikator dari Dosen, atau null bila belum dinilai. */
  lecturer: readonly number[] | null;
  /** Satu larik lima indikator untuk setiap rekan yang sudah menilai. */
  peers: readonly (readonly number[])[];
  /** Banyaknya rekan tim aktif yang seharusnya menilai (tanpa mahasiswa itu sendiri). */
  expectedPeers: number;
  self?: readonly number[] | null;
  target: number;
  /** Benar bila Dosen sudah menekan "Tetapkan Skor Akhir". */
  overridden?: boolean;
}

export interface SkillResult {
  status: SkillResultStatus;
  lecturerAvg: number | null;
  peerAvg: number | null;
  selfAvg: number | null;
  peerCount: number;
  finalScore: number | null;
  metTarget: boolean | null;
  needsSupport: boolean;
  weights: { lecturer: number; peer: number } | null;
}

function indicatorMean(scores: readonly number[], label: string): number {
  assertScores(scores, label);
  if (scores.length !== INDICATORS_PER_SKILL) {
    throw new RangeError(`${label}: diperlukan tepat ${INDICATORS_PER_SKILL} indikator.`);
  }
  return mean(scores);
}

/**
 * Skor Akhir = 60% Dosen + 40% rata-rata sejawat, dibulatkan dua desimal.
 * Perbandingan dengan target memakai angka yang sudah dibulatkan, sehingga
 * angka di layar dan keputusannya tidak pernah bertentangan.
 */
export function computeSkillResult(input: SkillScoreInput): SkillResult {
  const lecturer = input.lecturer ? indicatorMean(input.lecturer, "Skor Dosen") : null;
  const peers = input.peers.map((scores) => indicatorMean(scores, "Skor sejawat"));
  const peer = peers.length > 0 ? mean(peers) : null;
  const self = input.self ? indicatorMean(input.self, "Penilaian diri") : null;

  const base = {
    lecturerAvg: lecturer === null ? null : round2(lecturer),
    peerAvg: peer === null ? null : round2(peer),
    selfAvg: self === null ? null : round2(self),
    peerCount: peers.length,
  };
  const pending = (status: SkillResultStatus): SkillResult => ({
    ...base,
    status,
    finalScore: null,
    metTarget: null,
    needsSupport: false,
    weights: null,
  });

  if (lecturer === null) return pending("WAITING_LECTURER");
  if (peer === null && !input.overridden) return pending("WAITING_PEER");

  const weights = peer === null ? { lecturer: 1, peer: 0 } : { lecturer: LECTURER_WEIGHT, peer: PEER_WEIGHT };
  const finalScore = round2(weights.lecturer * lecturer + weights.peer * (peer ?? 0));
  const metTarget = finalScore >= input.target;
  const isFinal = input.overridden === true || peers.length >= input.expectedPeers;

  return {
    ...base,
    status: isFinal ? "FINAL" : "PROVISIONAL",
    finalScore,
    metTarget,
    needsSupport: !metTarget,
    weights,
  };
}

/** Tombol "Tetapkan Skor Akhir": Dosen sudah menilai, tenggat lewat, sejawat belum lengkap. */
export function canFinalizeByOverride(result: SkillResult, dueAt: Date | null, now: Date): boolean {
  return (
    dueAt !== null &&
    now.getTime() > dueAt.getTime() &&
    (result.status === "WAITING_PEER" || result.status === "PROVISIONAL")
  );
}

export interface ClassMastery {
  met: number;
  total: number;
  percent: number;
  required: number;
  achieved: boolean;
}

/** Mahasiswa yang belum memiliki skor tetap masuk penyebut. */
export function classMastery(met: number, total: number): ClassMastery {
  if (met < 0 || total < 0 || met > total) throw new RangeError("Jumlah mahasiswa tidak sah.");
  return {
    met,
    total,
    percent: total === 0 ? 0 : round2((met / total) * 100),
    required: Math.ceil((total * CLASS_MASTERY_PERCENT) / 100),
    // Bilangan bulat, agar tepat 75% tidak meleset karena pembulatan.
    achieved: total > 0 && met * 100 >= total * CLASS_MASTERY_PERCENT,
  };
}

export function isImprovementComplete(input: { action: string; visibleAt: string }): boolean {
  return input.action.trim().length > 0 && input.visibleAt.trim().length > 0;
}

// ───────────────────────── Aturan 3: ruang tim, gerbang tahap, veto ─────────────────────────

export const STAGE_INDICATOR_COUNT = 5;
export const STAGE_PASS_PERCENT = 70;
export const VALIDATION_ASPECT_COUNT = 7;

export type WorkStatus = "DRAFT" | "SUBMITTED" | "REVISION_REQUESTED" | "EMERGENCY_REVISION" | "PASSED";

/** Produk hanya dapat disunting sebelum dikirim atau ketika revisi diminta. */
export function isWorkEditable(status: WorkStatus): boolean {
  return status === "DRAFT" || status === "REVISION_REQUESTED" || status === "EMERGENCY_REVISION";
}

export interface SubmissionInput {
  status: WorkStatus;
  tpack: { content: string; pedagogy: string; technology: string };
  aiNotes: readonly { tool: string; assistedPart: string; verification: string }[];
  /** Berkas yang selesai terunggah. Tautan eksternal hanya pelengkap. */
  readyFileCount: number;
  activeMemberIds: readonly string[];
  /** Anggota yang penilaian dirinya lengkap (4 × 5 indikator). */
  selfAssessedIds: readonly string[];
  /** Pasangan penilai dan rekan yang dinilainya secara lengkap. */
  peerAssessments: readonly { assessorId: string; studentId: string }[];
}

export type SubmissionBlocker =
  | { code: "READ_ONLY" }
  | { code: "TPACK_INCOMPLETE" }
  | { code: "AI_NOTE_INCOMPLETE" }
  | { code: "PRODUCT_FILE_MISSING" }
  | { code: "NO_ACTIVE_MEMBER" }
  | { code: "SELF_ASSESSMENT_MISSING"; memberIds: string[] }
  | { code: "PEER_ASSESSMENT_MISSING"; memberIds: string[] };

const filled = (value: string) => value.trim().length > 0;

/** Tombol "Kirim Tahap" aktif hanya bila daftar ini kosong. */
export function findSubmissionBlockers(input: SubmissionInput): SubmissionBlocker[] {
  const blockers: SubmissionBlocker[] = [];
  const { tpack, aiNotes, activeMemberIds } = input;

  if (!isWorkEditable(input.status)) blockers.push({ code: "READ_ONLY" });
  if (![tpack.content, tpack.pedagogy, tpack.technology].every(filled)) {
    blockers.push({ code: "TPACK_INCOMPLETE" });
  }
  if (
    aiNotes.length === 0 ||
    !aiNotes.every((note) => [note.tool, note.assistedPart, note.verification].every(filled))
  ) {
    blockers.push({ code: "AI_NOTE_INCOMPLETE" });
  }
  if (input.readyFileCount < 1) blockers.push({ code: "PRODUCT_FILE_MISSING" });
  if (activeMemberIds.length === 0) blockers.push({ code: "NO_ACTIVE_MEMBER" });

  const selfDone = new Set(input.selfAssessedIds);
  const selfMissing = activeMemberIds.filter((id) => !selfDone.has(id));
  if (selfMissing.length > 0) blockers.push({ code: "SELF_ASSESSMENT_MISSING", memberIds: selfMissing });

  const peerDone = new Set(input.peerAssessments.map((item) => `${item.assessorId}→${item.studentId}`));
  const peerMissing = activeMemberIds.filter((assessor) =>
    activeMemberIds.some((student) => student !== assessor && !peerDone.has(`${assessor}→${student}`)),
  );
  if (peerMissing.length > 0) blockers.push({ code: "PEER_ASSESSMENT_MISSING", memberIds: peerMissing });

  return blockers;
}

export interface StageGateResult {
  total: number;
  percent: number;
  hasScoreOne: boolean;
  passed: boolean;
  label: "Tercapai Sangat Baik" | "Tercapai" | "Tercapai Sebagian" | "Belum Tercapai";
}

/** Tim lanjut bila capaian ≥ 70% pada lima indikator dan tidak ada skor 1. */
export function evaluateStageGate(scores: readonly number[]): StageGateResult {
  assertScores(scores, "Evaluasi tahap");
  if (scores.length !== STAGE_INDICATOR_COUNT) {
    throw new RangeError(`Evaluasi tahap memerlukan tepat ${STAGE_INDICATOR_COUNT} indikator.`);
  }
  const total = sum(scores);
  const percent = (total * 100) / (STAGE_INDICATOR_COUNT * 4);
  const hasScoreOne = scores.includes(1);
  return {
    total,
    percent,
    hasScoreOne,
    passed: percent >= STAGE_PASS_PERCENT && !hasScoreOne,
    label:
      percent >= 85
        ? "Tercapai Sangat Baik"
        : percent >= 70
          ? "Tercapai"
          : percent >= 55
            ? "Tercapai Sebagian"
            : "Belum Tercapai",
  };
}

export type FeasibilityCategory =
  | "VERY_FEASIBLE"
  | "FEASIBLE_MINOR"
  | "FAIR_NEEDS_REVISION"
  | "NOT_FEASIBLE"
  | "HAZARD_VETO";

export const FEASIBILITY_LABEL: Record<FeasibilityCategory, string> = {
  VERY_FEASIBLE: "Sangat Layak",
  FEASIBLE_MINOR: "Layak (Revisi Kecil)",
  FAIR_NEEDS_REVISION: "Cukup Layak (Perlu Revisi)",
  NOT_FEASIBLE: "Belum Layak",
  HAZARD_VETO: "Tidak Layak / Wajib Revisi Materi",
};

export interface ValidationResult {
  total: number;
  percent: number;
  category: FeasibilityCategory;
  label: string;
  vetoed: boolean;
}

/** Kelayakan = total 7 aspek / 28. Centang bahaya siswa mengalahkan angka berapa pun. */
export function evaluateTeacherValidation(scores: readonly number[], hasHazard: boolean): ValidationResult {
  assertScores(scores, "Validasi Guru Mitra");
  if (scores.length !== VALIDATION_ASPECT_COUNT) {
    throw new RangeError(`Validasi memerlukan ketujuh aspek (terisi ${scores.length}).`);
  }
  const total = sum(scores);
  const exact = (total * 100) / (VALIDATION_ASPECT_COUNT * 4);
  const category: FeasibilityCategory = hasHazard
    ? "HAZARD_VETO"
    : exact >= 85
      ? "VERY_FEASIBLE"
      : exact >= 70
        ? "FEASIBLE_MINOR"
        : exact >= 55
          ? "FAIR_NEEDS_REVISION"
          : "NOT_FEASIBLE";
  return { total, percent: round2(exact), category, label: FEASIBILITY_LABEL[category], vetoed: hasHazard };
}

/**
 * Status produk setelah keputusan Dosen dan hasil validasi. Veto keselamatan
 * yang belum dituntaskan selalu menang atas kelulusan gerbang Dosen.
 */
export function resolveWorkStatus(input: {
  current: WorkStatus;
  stagePassed: boolean | null;
  hasOpenHazard: boolean;
}): WorkStatus {
  if (input.hasOpenHazard) return "EMERGENCY_REVISION";
  if (input.stagePassed === true) return "PASSED";
  if (input.stagePassed === false) return "REVISION_REQUESTED";
  return input.current;
}

// ───────────────────────── Pembagian tim dan telaah silang ─────────────────────────

/** Bilangan acak di [0, 1). Disuntikkan agar hasilnya dapat diuji. */
export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Acak-seimbang: selisih ukuran antar-tim paling banyak satu orang. */
export function balancedTeams<T>(students: readonly T[], teamCount: number, random: Random): T[][] {
  if (!Number.isInteger(teamCount) || teamCount < 1) throw new RangeError("Jumlah tim harus sedikitnya satu.");
  if (students.length < teamCount) throw new RangeError("Jumlah tim melebihi jumlah mahasiswa.");
  const teams: T[][] = Array.from({ length: teamCount }, () => []);
  shuffle(students, random).forEach((student, i) => teams[i % teamCount].push(student));
  return teams;
}

/**
 * Setiap tim menelaah satu tim lain dan ditelaah tepat sekali. Dengan tiga tim
 * atau lebih, pola lingkaran juga mencegah dua tim saling menelaah.
 */
export function pairTeamsForReview(
  teamIds: readonly string[],
  random: Random,
): { reviewerTeamId: string; targetTeamId: string }[] {
  if (new Set(teamIds).size !== teamIds.length) throw new RangeError("Daftar tim memuat duplikat.");
  if (teamIds.length < 2) throw new RangeError("Telaah silang memerlukan sedikitnya dua tim.");
  const circle = shuffle(teamIds, random);
  return circle.map((reviewerTeamId, i) => ({
    reviewerTeamId,
    targetTeamId: circle[(i + 1) % circle.length],
  }));
}
