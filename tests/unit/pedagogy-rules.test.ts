import { describe, expect, it } from "vitest";
import {
  applyAttempt,
  balancedTeams,
  canAnswerClosing,
  canAnswerSegment,
  canFinalizeByOverride,
  canPlaySegment,
  classMastery,
  computeSkillResult,
  evaluateReadiness,
  evaluateStageGate,
  evaluateTeacherValidation,
  facetStatus,
  findMaterialIssues,
  findSubmissionBlockers,
  isImprovementComplete,
  isWorkEditable,
  mergeWithNext,
  NO_ATTEMPT,
  pairTeamsForReview,
  recommendOpeningQuestions,
  requiredQuestionCount,
  resolveWorkStatus,
  round2,
  splitSegment,
  type MaterialDraft,
  type QuestionStatus,
  type SegmentProgress,
  type SubmissionInput,
} from "@/lib/pedagogy-rules";

const five = (score: number) => [score, score, score, score, score];

/** Generator acak berbenih agar uji dapat diulang. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

describe("Aturan 1: percobaan kuis", () => {
  it("membuka segmen berikutnya saat jawaban benar", () => {
    expect(applyAttempt(NO_ATTEMPT, true)).toEqual({
      attempts: 1,
      status: "PASSED",
      attemptsLeft: 0,
      opensNext: true,
    });
  });

  it("menahan segmen berikutnya setelah salah pertama dan kedua", () => {
    const first = applyAttempt(NO_ATTEMPT, false);
    expect(first).toMatchObject({ status: "OPEN", attemptsLeft: 2, opensNext: false });
    expect(applyAttempt(first, false)).toMatchObject({ status: "OPEN", attemptsLeft: 1, opensNext: false });
  });

  it("membuka segmen dengan tanda Perlu Bimbingan pada salah ketiga", () => {
    expect(applyAttempt({ attempts: 2, status: "OPEN" }, false)).toEqual({
      attempts: 3,
      status: "NEEDS_GUIDANCE",
      attemptsLeft: 0,
      opensNext: true,
    });
  });

  it("tetap lulus bila benar pada percobaan ketiga", () => {
    expect(applyAttempt({ attempts: 2, status: "OPEN" }, true).status).toBe("PASSED");
  });

  it("menolak jawaban setelah soal selesai atau batas habis", () => {
    expect(() => applyAttempt({ attempts: 1, status: "PASSED" }, true)).toThrow();
    expect(() => applyAttempt({ attempts: 3, status: "NEEDS_GUIDANCE" }, true)).toThrow();
    expect(() => applyAttempt({ attempts: 3, status: "OPEN" }, true)).toThrow();
  });
});

describe("Aturan 1: urutan segmen", () => {
  const segments = (...items: [boolean, QuestionStatus][]): SegmentProgress[] =>
    items.map(([watched, question], i) => ({ order: i + 1, watched, question }));

  it("hanya segmen pertama yang terbuka di awal", () => {
    const start = segments([false, "OPEN"], [false, "OPEN"]);
    expect(canPlaySegment(start, 1)).toBe(true);
    expect(canPlaySegment(start, 2)).toBe(false);
    expect(canPlaySegment(start, 9)).toBe(false);
  });

  it("soal tidak dapat dijawab sebelum segmen selesai diputar", () => {
    expect(canAnswerSegment(segments([false, "OPEN"]), 1)).toBe(false);
    expect(canAnswerSegment(segments([true, "OPEN"]), 1)).toBe(true);
    expect(canAnswerSegment(segments([true, "PASSED"]), 1)).toBe(false);
  });

  it("tidak dapat melompati segmen yang belum tuntas", () => {
    expect(canAnswerSegment(segments([true, "OPEN"], [true, "OPEN"]), 2)).toBe(false);
  });

  it("segmen gagal 3x tetap membuka segmen berikutnya", () => {
    expect(canPlaySegment(segments([true, "NEEDS_GUIDANCE"], [false, "OPEN"]), 2)).toBe(true);
  });

  it("soal penutup menunggu semua segmen tuntas", () => {
    expect(canAnswerClosing({ segments: segments([true, "PASSED"], [true, "OPEN"]), closing: "OPEN" })).toBe(false);
    expect(
      canAnswerClosing({ segments: segments([true, "PASSED"], [true, "NEEDS_GUIDANCE"]), closing: "OPEN" }),
    ).toBe(true);
    expect(canAnswerClosing({ segments: [], closing: "OPEN" })).toBe(false);
  });
});

describe("Aturan 1: status Siap", () => {
  const complete = {
    segments: [1, 2, 3, 4].map((order) => ({ order, watched: true, question: "PASSED" as QuestionStatus })),
    closing: "PASSED" as QuestionStatus,
    readingsDone: true,
    forumQuestionSent: true,
  };
  const failing = (...orders: number[]) =>
    complete.segments.map((segment) =>
      orders.includes(segment.order) ? { ...segment, question: "NEEDS_GUIDANCE" as const } : segment,
    );

  it("Siap bila keempat syarat selesai", () => {
    expect(evaluateReadiness(complete)).toMatchObject({ isReady: true, missing: [], label: "Siap" });
  });

  it("tetap Siap dengan sub-status setelah gagal 3x", () => {
    expect(evaluateReadiness({ ...complete, segments: failing(3) })).toMatchObject({
      isReady: true,
      reinforcementSegments: [3],
      label: "Siap — Perlu Penguatan Segmen 3",
    });
    expect(evaluateReadiness({ ...complete, segments: failing(4, 2, 1) }).label).toBe(
      "Siap — Perlu Penguatan Segmen 1, 2, dan 4",
    );
  });

  it("menandai soal penutup yang gagal 3x", () => {
    expect(evaluateReadiness({ ...complete, segments: failing(2), closing: "NEEDS_GUIDANCE" }).label).toBe(
      "Siap — Perlu Penguatan Segmen 2 dan Soal Penutup",
    );
  });

  it.each([
    ["VIDEO", { segments: complete.segments.map((s) => (s.order === 4 ? { ...s, watched: false } : s)) }],
    ["QUIZ", { closing: "OPEN" as QuestionStatus }],
    ["READING", { readingsDone: false }],
    ["FORUM", { forumQuestionSent: false }],
  ])("Belum Siap bila %s belum selesai", (requirement, change) => {
    expect(evaluateReadiness({ ...complete, ...change })).toMatchObject({
      isReady: false,
      missing: [requirement],
      label: "Belum Siap",
    });
  });

  it("unit tanpa segmen tidak pernah Siap", () => {
    expect(evaluateReadiness({ ...complete, segments: [] }).isReady).toBe(false);
  });

  it("memetakan status ke warna faset", () => {
    expect(facetStatus({ isOpen: false, isComplete: true, needsReinforcement: true })).toBe("LOCKED");
    expect(facetStatus({ isOpen: true, isComplete: false, needsReinforcement: true })).toBe("ACTIVE");
    expect(facetStatus({ isOpen: true, isComplete: true, needsReinforcement: false })).toBe("COMPLETED");
    expect(facetStatus({ isOpen: true, isComplete: true, needsReinforcement: true })).toBe("NEEDS_GUIDANCE");
  });
});

describe("Aturan 1: usulan 15 menit pembuka", () => {
  const stat = (questionId: string, answered: number, failedAllAttempts: number, wrongFirstAttempt: number) => ({
    questionId,
    prompt: questionId,
    answered,
    failedAllAttempts,
    wrongFirstAttempt,
  });

  it("mengurutkan menurut proporsi gagal 3x, lalu salah pertama", () => {
    const result = recommendOpeningQuestions([
      stat("a", 30, 1, 10),
      stat("b", 10, 2, 4),
      stat("c", 30, 1, 15),
      stat("d", 30, 0, 0),
      stat("e", 0, 0, 0),
    ]);
    expect(result.map((item) => item.questionId)).toEqual(["b", "c", "a"]);
  });
});

describe("Pemotong segmen non-destruktif", () => {
  const segments = [
    { startSec: 0, endSec: 180, title: "Awal", hasQuestion: true },
    { startSec: 180, endSec: 540, title: "Inti", hasQuestion: true },
  ];
  const draft: MaterialDraft = {
    durationSec: 540,
    maxSegmentSec: 360,
    segments,
    hasClosingQuestion: true,
    readingCount: 1,
  };

  it("membagi di tengah tanpa celah dan meminta soal baru", () => {
    const result = splitSegment(segments, 1);
    expect(result.map((s) => [s.startSec, s.endSec, s.hasQuestion])).toEqual([
      [0, 180, true],
      [180, 360, true],
      [360, 540, false],
    ]);
    expect(requiredQuestionCount(result.length)).toBe(4);
    expect(findMaterialIssues({ ...draft, segments: result })).toEqual(["SEGMENT_WITHOUT_QUESTION"]);
  });

  it("menggabungkan kembali menjadi rentang semula", () => {
    expect(mergeWithNext(splitSegment(segments, 1), 1)).toEqual(segments);
  });

  it("menolak potongan terlalu pendek dan indeks salah", () => {
    expect(() => splitSegment(segments, 0, 5)).toThrow();
    expect(() => splitSegment(segments, 7)).toThrow();
    expect(() => mergeWithNext(segments, 1)).toThrow();
  });

  it("menerima batas tepat 8 dan 12 menit", () => {
    const sized = (durationSec: number): MaterialDraft => ({
      ...draft,
      durationSec,
      maxSegmentSec: 720,
      segments: [{ startSec: 0, endSec: durationSec, title: "Utuh", hasQuestion: true }],
    });
    expect(findMaterialIssues(sized(480))).toEqual([]);
    expect(findMaterialIssues(sized(720))).toEqual([]);
    expect(findMaterialIssues(sized(479))).toEqual(["VIDEO_DURATION"]);
    expect(findMaterialIssues(sized(721))).toContain("VIDEO_DURATION");
  });

  it("menemukan celah, segmen kepanjangan, dan kelengkapan yang kurang", () => {
    expect(
      findMaterialIssues({
        durationSec: 540,
        maxSegmentSec: 240,
        segments: [segments[0], { ...segments[1], startSec: 200 }],
        hasClosingQuestion: false,
        readingCount: 0,
      }),
    ).toEqual(["SEGMENTS_NOT_CONTIGUOUS", "SEGMENT_TOO_LONG", "CLOSING_QUESTION_MISSING", "READING_MISSING"]);
  });
});

describe("Aturan 2: skor 4C", () => {
  it("menghitung 60% Dosen + 40% rata-rata sejawat", () => {
    const result = computeSkillResult({
      lecturer: five(2),
      peers: [five(3), five(3), five(2)],
      expectedPeers: 3,
      self: five(4),
      target: 2.5,
    });
    // 0,6 × 2 + 0,4 × 2,6667 = 2,2667
    expect(result).toMatchObject({
      status: "FINAL",
      finalScore: 2.27,
      peerAvg: 2.67,
      selfAvg: 4,
      metTarget: false,
      needsSupport: true,
    });
  });

  it("penilaian diri tidak mengubah skor akhir", () => {
    const base = { lecturer: five(3), peers: [five(3)], expectedPeers: 1, target: 3 };
    expect(computeSkillResult({ ...base, self: five(1) }).finalScore).toBe(3);
    expect(computeSkillResult({ ...base, self: null }).finalScore).toBe(3);
  });

  it("menunggu Dosen, lalu menunggu sejawat", () => {
    expect(computeSkillResult({ lecturer: null, peers: [five(4)], expectedPeers: 1, target: 2 }).status).toBe(
      "WAITING_LECTURER",
    );
    expect(computeSkillResult({ lecturer: five(4), peers: [], expectedPeers: 3, target: 2 })).toMatchObject({
      status: "WAITING_PEER",
      finalScore: null,
      metTarget: null,
      needsSupport: false,
    });
  });

  it("bersifat sementara bila sebagian sejawat sudah menilai", () => {
    expect(computeSkillResult({ lecturer: five(3), peers: [five(2)], expectedPeers: 3, target: 2.5 })).toMatchObject({
      status: "PROVISIONAL",
      finalScore: 2.6,
    });
  });

  it("override memakai sejawat yang ada", () => {
    expect(
      computeSkillResult({ lecturer: five(3), peers: [five(2)], expectedPeers: 3, target: 2.5, overridden: true }),
    ).toMatchObject({ status: "FINAL", finalScore: 2.6, weights: { lecturer: 0.6, peer: 0.4 } });
  });

  it("override memakai 100% skor Dosen bila tidak ada sejawat", () => {
    expect(
      computeSkillResult({ lecturer: [3, 3, 2, 3, 3], peers: [], expectedPeers: 3, target: 2.5, overridden: true }),
    ).toMatchObject({ status: "FINAL", finalScore: 2.8, weights: { lecturer: 1, peer: 0 }, metTarget: true });
  });

  it("override tidak dapat menggantikan skor Dosen yang kosong", () => {
    expect(
      computeSkillResult({ lecturer: null, peers: [five(3)], expectedPeers: 1, target: 2, overridden: true }).status,
    ).toBe("WAITING_LECTURER");
  });

  it("tepat pada target berarti tercapai", () => {
    const result = computeSkillResult({ lecturer: five(3), peers: [five(3)], expectedPeers: 1, target: 3 });
    expect(result.finalScore).toBe(3);
    expect(result.metTarget).toBe(true);
    // 0,6 × 2,2 + 0,4 × 2,95 memakai angka yang rawan galat biner.
    expect(round2(0.6 * 2.2 + 0.4 * 2.95)).toBe(2.5);
    expect(round2(2.675)).toBe(2.68);
  });

  it("menolak skor di luar 1–4 dan jumlah indikator yang salah", () => {
    const run = (lecturer: number[]) => () =>
      computeSkillResult({ lecturer, peers: [five(3)], expectedPeers: 1, target: 2 });
    expect(run([3, 3, 3, 3])).toThrow();
    expect(run([3, 3, 3, 3, 0])).toThrow();
    expect(run([3, 3, 3, 3, 5])).toThrow();
    expect(run([3, 3, 3, 3, 2.5])).toThrow();
  });

  it("tombol Tetapkan Skor Akhir hanya aktif setelah tenggat", () => {
    const waiting = computeSkillResult({ lecturer: five(3), peers: [], expectedPeers: 2, target: 2 });
    const final = computeSkillResult({ lecturer: five(3), peers: [five(3)], expectedPeers: 1, target: 2 });
    const noLecturer = computeSkillResult({ lecturer: null, peers: [], expectedPeers: 1, target: 2 });
    const due = new Date("2027-01-10T16:59:00Z");
    const after = new Date("2027-01-10T17:00:00Z");
    expect(canFinalizeByOverride(waiting, due, due)).toBe(false);
    expect(canFinalizeByOverride(waiting, due, after)).toBe(true);
    expect(canFinalizeByOverride(waiting, null, after)).toBe(false);
    expect(canFinalizeByOverride(final, due, after)).toBe(false);
    expect(canFinalizeByOverride(noLecturer, due, after)).toBe(false);
  });

  it("kelas tuntas tepat pada 75%", () => {
    expect(classMastery(24, 32)).toMatchObject({ achieved: true, required: 24, percent: 75 });
    expect(classMastery(23, 32).achieved).toBe(false);
    expect(classMastery(23, 31)).toMatchObject({ achieved: false, required: 24 });
    expect(classMastery(0, 0).achieved).toBe(false);
    expect(() => classMastery(5, 4)).toThrow();
  });

  it("tindakan perbaikan memerlukan kedua isian", () => {
    expect(isImprovementComplete({ action: "Menguji dua gagasan", visibleAt: "Draf 2" })).toBe(true);
    expect(isImprovementComplete({ action: "Menguji dua gagasan", visibleAt: "  " })).toBe(false);
  });
});

describe("Aturan 3: Kirim Tahap", () => {
  const members = ["rani", "bagas", "sinta"];
  const allPairs = members.flatMap((assessorId) =>
    members.filter((id) => id !== assessorId).map((studentId) => ({ assessorId, studentId })),
  );
  const complete: SubmissionInput = {
    status: "DRAFT",
    tpack: { content: "Isi", pedagogy: "Pedagogi", technology: "Teknologi" },
    aiNotes: [{ tool: "Alat", assistedPart: "Bagian", verification: "Pemeriksaan" }],
    readyFileCount: 1,
    activeMemberIds: members,
    selfAssessedIds: members,
    peerAssessments: allPairs,
  };

  it("terbuka bila semuanya lengkap", () => {
    expect(findSubmissionBlockers(complete)).toEqual([]);
  });

  it("menyebutkan setiap bagian yang kurang", () => {
    const codes = findSubmissionBlockers({
      ...complete,
      tpack: { ...complete.tpack, technology: "   " },
      aiNotes: [],
      readyFileCount: 0,
      selfAssessedIds: ["rani", "bagas"],
      peerAssessments: allPairs.filter((p) => !(p.assessorId === "bagas" && p.studentId === "sinta")),
    });
    expect(codes).toEqual([
      { code: "TPACK_INCOMPLETE" },
      { code: "AI_NOTE_INCOMPLETE" },
      { code: "PRODUCT_FILE_MISSING" },
      { code: "SELF_ASSESSMENT_MISSING", memberIds: ["sinta"] },
      { code: "PEER_ASSESSMENT_MISSING", memberIds: ["bagas"] },
    ]);
  });

  it("menolak catatan AI yang hanya terisi sebagian", () => {
    expect(
      findSubmissionBlockers({ ...complete, aiNotes: [{ tool: "Alat", assistedPart: "", verification: "Ya" }] }),
    ).toEqual([{ code: "AI_NOTE_INCOMPLETE" }]);
  });

  it("mengabaikan anggota yang sudah pindah tim", () => {
    expect(findSubmissionBlockers({ ...complete, activeMemberIds: ["rani", "bagas"] })).toEqual([]);
  });

  it("tim satu orang tidak memerlukan penilaian sejawat", () => {
    expect(
      findSubmissionBlockers({ ...complete, activeMemberIds: ["rani"], selfAssessedIds: ["rani"], peerAssessments: [] }),
    ).toEqual([]);
  });

  it("menolak pengiriman ulang saat terkunci dan mengizinkannya saat revisi", () => {
    expect(findSubmissionBlockers({ ...complete, status: "SUBMITTED" })).toEqual([{ code: "READ_ONLY" }]);
    expect(findSubmissionBlockers({ ...complete, status: "PASSED" })).toEqual([{ code: "READ_ONLY" }]);
    expect(findSubmissionBlockers({ ...complete, status: "EMERGENCY_REVISION" })).toEqual([]);
    expect(["DRAFT", "REVISION_REQUESTED", "EMERGENCY_REVISION"].every((s) => isWorkEditable(s as never))).toBe(true);
  });
});

describe("Aturan 3: gerbang tahap Dosen", () => {
  it("lulus tepat pada 70%", () => {
    expect(evaluateStageGate([3, 3, 3, 3, 2])).toMatchObject({ percent: 70, passed: true, label: "Tercapai" });
  });

  it("tertahan di bawah 70%", () => {
    expect(evaluateStageGate([3, 3, 3, 2, 2])).toMatchObject({ percent: 65, passed: false });
  });

  it("tertahan oleh satu skor 1 walau rata-ratanya tinggi", () => {
    expect(evaluateStageGate([4, 4, 4, 4, 1])).toMatchObject({ percent: 85, hasScoreOne: true, passed: false });
  });

  it("menolak penilaian yang belum lengkap", () => {
    expect(() => evaluateStageGate([4, 4, 4, 4])).toThrow();
    expect(() => evaluateStageGate([4, 4, 4, 4, 0])).toThrow();
  });
});

describe("Aturan 3: validasi Guru Mitra", () => {
  // Total 24, 23, 20, 19, 16, 15 mengapit ketiga ambang kategori.
  it.each([
    [[4, 4, 4, 4, 4, 4, 4], 100, "VERY_FEASIBLE"],
    [[4, 4, 4, 3, 3, 3, 3], 85.71, "VERY_FEASIBLE"],
    [[4, 4, 3, 3, 3, 3, 3], 82.14, "FEASIBLE_MINOR"],
    [[3, 3, 3, 3, 3, 3, 2], 71.43, "FEASIBLE_MINOR"],
    [[3, 3, 3, 3, 3, 2, 2], 67.86, "FAIR_NEEDS_REVISION"],
    [[3, 3, 2, 2, 2, 2, 2], 57.14, "FAIR_NEEDS_REVISION"],
    [[3, 2, 2, 2, 2, 2, 2], 53.57, "NOT_FEASIBLE"],
    [[1, 1, 1, 1, 1, 1, 1], 25, "NOT_FEASIBLE"],
  ])("%j menghasilkan %f%% dan %s", (scores, percent, category) => {
    expect(evaluateTeacherValidation(scores, false)).toMatchObject({ percent, category, vetoed: false });
  });

  it("veto bahaya siswa mengalahkan skor sempurna", () => {
    expect(evaluateTeacherValidation([4, 4, 4, 4, 4, 4, 4], true)).toMatchObject({
      percent: 100,
      category: "HAZARD_VETO",
      label: "Tidak Layak / Wajib Revisi Materi",
      vetoed: true,
    });
  });

  it("menolak bila belum ketujuh aspek dinilai", () => {
    expect(() => evaluateTeacherValidation([4, 4, 4, 4, 4, 4], false)).toThrow();
  });

  it("veto menang atas kelulusan Dosen sampai dituntaskan", () => {
    expect(resolveWorkStatus({ current: "SUBMITTED", stagePassed: true, hasOpenHazard: true })).toBe(
      "EMERGENCY_REVISION",
    );
    expect(resolveWorkStatus({ current: "EMERGENCY_REVISION", stagePassed: true, hasOpenHazard: false })).toBe(
      "PASSED",
    );
    expect(resolveWorkStatus({ current: "SUBMITTED", stagePassed: false, hasOpenHazard: false })).toBe(
      "REVISION_REQUESTED",
    );
    expect(resolveWorkStatus({ current: "SUBMITTED", stagePassed: null, hasOpenHazard: false })).toBe("SUBMITTED");
  });
});

describe("Pembagian tim dan telaah silang", () => {
  it("membagi 32 mahasiswa ke 7 tim dengan selisih paling banyak satu", () => {
    const students = Array.from({ length: 32 }, (_, i) => i);
    const teams = balancedTeams(students, 7, seeded(3));
    const sizes = teams.map((team) => team.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(teams.flat().sort((a, b) => a - b)).toEqual(students);
  });

  it("menolak jumlah tim yang tidak masuk akal", () => {
    expect(() => balancedTeams([1, 2], 3, Math.random)).toThrow();
    expect(() => balancedTeams([1, 2], 0, Math.random)).toThrow();
  });

  it("setiap tim menelaah dan ditelaah tepat sekali, tidak pernah dirinya", () => {
    const ids = ["t1", "t2", "t3", "t4", "t5", "t6", "t7"];
    for (let seed = 1; seed <= 200; seed += 1) {
      const pairs = pairTeamsForReview(ids, seeded(seed));
      expect(pairs.map((p) => p.reviewerTeamId).sort()).toEqual(ids);
      expect(pairs.map((p) => p.targetTeamId).sort()).toEqual(ids);
      expect(pairs.every((p) => p.reviewerTeamId !== p.targetTeamId)).toBe(true);
      const keys = new Set(pairs.map((p) => `${p.reviewerTeamId}>${p.targetTeamId}`));
      expect(pairs.some((p) => keys.has(`${p.targetTeamId}>${p.reviewerTeamId}`))).toBe(false);
    }
  });

  it("dua tim saling menelaah, satu tim ditolak", () => {
    expect(pairTeamsForReview(["a", "b"], seeded(1))).toHaveLength(2);
    expect(() => pairTeamsForReview(["a"], seeded(1))).toThrow();
    expect(() => pairTeamsForReview(["a", "a"], seeded(1))).toThrow();
  });
});
