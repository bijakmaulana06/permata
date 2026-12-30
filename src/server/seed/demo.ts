import { createHash } from "node:crypto";
import {
  applyAttempt,
  computeSkillResult,
  evaluateReadiness,
  evaluateStageGate,
  evaluateTeacherValidation,
  facetStatus,
  NO_ATTEMPT,
  resolveWorkStatus,
  STAGE_TARGETS,
  type AttemptState,
  type QuestionStatus,
} from "@/lib/pedagogy-rules";
import { WIB_OFFSET_MS } from "@/lib/reminders";
import type { Db, Tx } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { refreshSkillResults } from "@/server/skill-results";
import { SKILL_KEYS, UAS_ITEMS } from "./content";
import { seedCurriculum } from "./curriculum";
import { seedMaster } from "./master";
import rawStudents from "./data/students.json";

/** Token undangan khusus sandbox. Bukan rahasia: hanya membuka produk demo. */
export const DEMO_TEACHER_TOKEN = "demo-guru-mitra";
export const DEMO_CLASS_CODE = "DEMO26";
export const DEMO_EMAILS = {
  student: "rani@demo.permata.invalid",
  lecturer: "dosen@demo.permata.invalid",
  coordinator: "koordinator@demo.permata.invalid",
} as const;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const DAY = 86_400_000;
const CURRENT_MEETING = 9;
const TEAM_COUNT = 7;

interface DemoStudent {
  n: string;
  g: number;
  /** Skor Dosen, sejawat, dan diri per keterampilan untuk Tahap 1 dan 2. */
  d: number[][];
  p: number[][];
  u: number[][];
}
const students = rawStudents as DemoStudent[];

/** Skor lima indikator Evaluasi Tahap untuk tujuh tim pada Tahap 1 dan 2. */
const TEAM_STAGE_SCORES = [
  [[3, 3, 3, 3, 2], [3, 4, 3, 3, 3], [4, 3, 4, 4, 3], [3, 3, 2, 3, 3], [3, 4, 3, 3, 4], [3, 2, 3, 3, 3], [3, 4, 4, 3, 3]],
  [[3, 3, 3, 3, 3], [3, 3, 4, 3, 2], [4, 4, 3, 4, 4], [3, 3, 3, 3, 3], [4, 3, 3, 3, 3], [3, 2, 3, 2, 2], [3, 4, 3, 3, 3]],
];

const TEAMS = [
  ["Buku Cerita Air di Desaku", "Siswa sulit mengurutkan peristiwa dalam daur air.", "Kelas V"],
  ["LKPD Pecahan di Sekitarku", "Siswa belum memahami pecahan sebagai bagian yang sama besar.", "Kelas III"],
  ["Kartu Jelajah Nusantara", "Siswa mengenal nama daerah, tetapi belum mengaitkannya dengan budaya.", "Kelas IV"],
  ["Modul Tumbuhan di Halaman Sekolah", "Siswa menghafal bagian tumbuhan tanpa mengamatinya langsung.", "Kelas IV"],
  ["Permainan Papan Pasar Bilangan", "Siswa ragu menghitung kembalian dalam situasi nyata.", "Kelas II"],
  ["Buku Bergambar Hak dan Kewajiban", "Siswa belum membedakan hak dan kewajiban di rumah.", "Kelas II"],
  ["Peta Cerita Rakyat", "Siswa membaca lancar, tetapi sulit menemukan gagasan utama.", "Kelas V"],
];

const DUTIES = [
  "Ketua tim dan penulis isi",
  "Perancang kegiatan",
  "Penyunting bahasa dan tampilan",
  "Penghubung sekolah dan dokumentasi",
  "Peneliti kebutuhan siswa",
];

const FORUM_QUESTIONS = [
  "Apakah kalimat pendek selalu lebih mudah dipahami?",
  "Bolehkah memakai gambar dari internet bila sumbernya ditulis?",
  "Berapa kegiatan yang cukup untuk delapan halaman?",
  "Bagaimana menjelaskan istilah baru tanpa membuat halaman penuh?",
];

/** Menyebar rata-rata skor ke lima indikator tanpa keluar dari rentang 1–4. */
function spread(total: number, cells: number): number[] {
  const base = Math.floor(total / cells);
  const extra = total - base * cells;
  return Array.from({ length: cells }, (_, i) => Math.min(4, Math.max(1, base + (i < extra ? 1 : 0))));
}

/** Selasa berikutnya pukul 09.00 WIB, sedikitnya dua hari lagi. */
function nextClass(now: Date): Date {
  const wib = new Date(now.getTime() + WIB_OFFSET_MS + 2 * DAY);
  const daysAhead = (2 - wib.getUTCDay() + 7) % 7;
  const midnight = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() + daysAhead);
  return new Date(midnight + 9 * 3_600_000 - WIB_OFFSET_MS);
}

async function deleteDemo(db: Tx) {
  // Hanya baris bertanda sandbox. Data kelas nyata tidak pernah tersentuh.
  await db.classroom.deleteMany({ where: { isDemoSandbox: true } });
  await db.story.deleteMany({ where: { isDemoSandbox: true } });
  await db.user.deleteMany({ where: { isDemoSandbox: true } });
}

/** Membangun ulang seluruh kelas Demo dalam satu transaksi. */
export async function resetDemo(db: Db, now = new Date()) {
  await db.$transaction(
    async (tx) => {
      // Dua penguji yang menekan "Reset" bersamaan dilayani bergiliran.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(727016)`;
      await deleteDemo(tx);
      await seedMaster(tx);
      await buildDemo(tx, now);
    },
    { timeout: 60_000, maxWait: 60_000 },
  );
}

/** Dipakai saat pemasangan: tidak mengulang bila kelas Demo sudah ada. */
export async function ensureDemo(db: Db) {
  const existing = await db.classroom.count({ where: { isDemoSandbox: true } });
  if (existing === 0) await resetDemo(db);
  return existing === 0;
}

async function buildDemo(db: Tx, now: Date) {
  const demoUser = { isDemoSandbox: true, emailVerified: now };
  const lecturer = await db.user.create({
    data: { ...demoUser, name: "Dosen Demo", email: DEMO_EMAILS.lecturer, role: "LECTURER" },
  });
  await db.user.create({
    data: { ...demoUser, name: "Koordinator Demo", email: DEMO_EMAILS.coordinator, role: "COORDINATOR_ADMIN" },
  });
  const users = await db.user.createManyAndReturn({
    data: students.map((student) => ({
      ...demoUser,
      name: student.n,
      email: `${student.n.toLowerCase()}@demo.permata.invalid`,
      role: "STUDENT" as const,
    })),
  });
  const userId = new Map(users.map((user) => [user.name!, user.id]));
  const idOf = (student: DemoStudent) => userId.get(student.n)!;

  const classroom = await db.classroom.create({
    data: {
      name: "PGSD 2026 A (Demo)",
      courseName: "Pengembangan Bahan Ajar Inovatif",
      semester: "Semester Demo",
      joinCode: DEMO_CLASS_CODE,
      isDemoSandbox: true,
      lecturers: { create: { userId: lecturer.id } },
      enrollments: {
        create: students.map((student, i) => ({
          userId: idOf(student),
          studentNumber: `DEMO-${String(i + 1).padStart(3, "0")}`,
        })),
      },
    },
  });
  const classId = classroom.id;

  const current = nextClass(now);
  await seedCurriculum(db, classId, {
    startsAt: (n) => new Date(current.getTime() + (n - CURRENT_MEETING) * 7 * DAY),
  });

  // Pertemuan berjalan selalu sudah terbuka, kapan pun demo diatur ulang.
  await db.meeting.updateMany({
    where: { classId, number: CURRENT_MEETING, opensAt: { gt: now } },
    data: { opensAt: now },
  });

  await seedLearning(db, classId, idOf, now);
  const teams = await seedTeams(db, classId, idOf);
  await seedScores(db, classId, idOf, lecturer.id, now);
  await seedWorks(db, classId, teams, idOf, lecturer.id, now);

  await db.uasPortfolio.create({
    data: {
      classId,
      studentId: userId.get("Rani")!,
      items: {
        create: UAS_ITEMS.map((title, i) => ({
          order: i + 1,
          title,
          isComplete: i < 2,
          note: ["Disetujui, pertemuan 5", "Layak dengan revisi kecil, pertemuan 8"][i] ?? null,
        })),
      },
    },
  });

  await db.story.create({
    data: {
      isDemoSandbox: true,
      name: "Kontributor Contoh",
      institution: "Kampus Contoh",
      email: "kontributor@demo.permata.invalid",
      role: "Dosen PGSD",
      context: "Fase 1 dan 2, kelas dengan akses internet terbatas",
      body: "Contoh cerita untuk Mode Demo. Video dibagi menjadi empat segmen dan diunduh di kampus. Pertanyaan setiap segmen dikumpulkan di kertas, lalu dibahas pada 15 menit pertama.",
    },
  });
}

type IdOf = (student: DemoStudent) => string;

/** Unit 1–7 tuntas. Unit 8 mengikuti sebaran 24 dari 32 mahasiswa Siap. */
async function seedLearning(db: Tx, classId: string, idOf: IdOf, now: Date) {
  const units = await db.unit.findMany({
    where: { classId, number: { lte: 8 } },
    orderBy: { number: "asc" },
    include: {
      readings: true,
      meetings: true,
      video: {
        include: {
          segments: { orderBy: { order: "asc" } },
          questions: { include: { options: { orderBy: { order: "asc" } } } },
        },
      },
    },
  });
  const meetings = await db.meeting.findMany({ where: { classId }, orderBy: { number: "asc" } });

  const watches: Prisma.SegmentWatchCreateManyInput[] = [];
  const attempts: Prisma.QuizAttemptCreateManyInput[] = [];
  const progress: Prisma.QuestionProgressCreateManyInput[] = [];
  const marks: Prisma.ReadingMarkCreateManyInput[] = [];
  const posts: Prisma.ForumPostCreateManyInput[] = [];
  const readiness: Prisma.UnitReadinessCreateManyInput[] = [];
  const reinforced = new Map<string, boolean>();

  for (const unit of units) {
    const isCurrent = unit.number === 8;
    const required = meetings.find((m) => unit.meetings.some((link) => link.isRequired && link.meetingId === m.id))!;
    const finishedAt = isCurrent
      ? new Date(now.getTime() - DAY / 2)
      : new Date(required.startsAt!.getTime() - DAY);

    students.forEach((student, s) => {
      const userId = idOf(student);
      // Urutan tetap: mahasiswa di ujung daftar belum menyelesaikan Unit 8.
      const rank = (s * 5) % students.length;
      const did = (limit: number) => !isCurrent || rank < limit;
      // Rani berhenti di soal segmen 2 agar pengunjung dapat mencoba kuis. Dua rekan
      // menggantikannya dalam hitungan, sehingga sebaran kelas tidak berubah.
      const isVisitor = isCurrent && student.n === "Rani";
      const watchedAll = !isVisitor && (did(31) || rank === 31);
      const quizDone = !isVisitor && (did(26) || rank === 26);
      const read = did(28);
      const asked = did(24);

      const segmentStates = unit.video!.segments.map((segment) => {
        const question = unit.video!.questions.find((q) => q.segmentId === segment.id)!;
        const watched = watchedAll || (isVisitor && segment.order <= 2);
        if (watched) {
          watches.push({
            userId,
            segmentId: segment.id,
            maxWatchedSec: segment.endSec - segment.startSec,
            completedAt: finishedAt,
          });
        }
        return {
          order: segment.order,
          watched,
          question: quizDone || (isVisitor && segment.order === 1) ? answer(userId, question, s + segment.order * 3 + unit.number) : ("OPEN" as const),
        };
      });
      const closingQuestion = unit.video!.questions.find((q) => q.kind === "CLOSING")!;
      const closing: QuestionStatus = quizDone ? answer(userId, closingQuestion, s * 2 + unit.number) : "OPEN";

      if (read) marks.push(...unit.readings.map((reading) => ({ userId, readingId: reading.id, readAt: finishedAt })));
      if (asked) {
        posts.push({
          classId,
          unitId: unit.id,
          authorId: userId,
          body: isCurrent
            ? FORUM_QUESTIONS[s % FORUM_QUESTIONS.length]
            : `Bagaimana menerapkan "${unit.title}" di sekolah mitra kami?`,
          createdAt: finishedAt,
        });
      }

      const result = evaluateReadiness({
        segments: segmentStates,
        closing,
        readingsDone: read,
        forumQuestionSent: asked,
      });
      readiness.push({
        userId,
        unitId: unit.id,
        isReady: result.isReady,
        readyAt: result.isReady ? finishedAt : null,
        reinforcementSegments: result.reinforcementSegments,
        closingNeedsGuidance: result.closingNeedsGuidance,
      });
      if (result.needsReinforcement) reinforced.set(`${userId}:${required.id}`, true);
    });
  }

  function answer(
    userId: string,
    question: { id: string; options: { id: string; isCorrect: boolean }[] },
    salt: number,
  ): QuestionStatus {
    // Sebagian besar benar di awal, sebagian perlu mengulang, sedikit gagal 3x.
    const wrongFirst = salt % 29 === 0 ? 3 : salt % 5 === 0 ? 1 : 0;
    const wrong = question.options.filter((option) => !option.isCorrect);
    const right = question.options.find((option) => option.isCorrect)!;
    let state: AttemptState = NO_ATTEMPT;
    while (state.status === "OPEN") {
      const isCorrect = state.attempts >= wrongFirst;
      const option = isCorrect ? right : wrong[state.attempts % wrong.length];
      state = applyAttempt(state, isCorrect);
      attempts.push({ userId, questionId: question.id, optionId: option.id, attemptNo: state.attempts, isCorrect });
    }
    progress.push({
      userId,
      questionId: question.id,
      attempts: state.attempts,
      status: state.status,
      resolvedAt: now,
    });
    return state.status;
  }

  await db.segmentWatch.createMany({ data: watches });
  await db.quizAttempt.createMany({ data: attempts });
  await db.questionProgress.createMany({ data: progress });
  await db.readingMark.createMany({ data: marks });
  await db.forumPost.createMany({ data: posts });
  await db.unitReadiness.createMany({ data: readiness });
  await db.meetingProgress.createMany({
    data: students.flatMap((student) =>
      meetings.map((meeting) => {
        const isComplete = meeting.number < CURRENT_MEETING;
        return {
          userId: idOf(student),
          meetingId: meeting.id,
          status: facetStatus({
            isOpen: meeting.number <= CURRENT_MEETING,
            isComplete,
            needsReinforcement: reinforced.has(`${idOf(student)}:${meeting.id}`),
          }),
          completedAt: isComplete ? meeting.startsAt : null,
        };
      }),
    ),
  });
}

async function seedTeams(db: Tx, classId: string, idOf: IdOf) {
  for (let i = 0; i < TEAM_COUNT; i += 1) {
    const members = students.filter((student) => student.g === i + 1);
    const [productTitle, productBrief, targetGrade] = TEAMS[i];
    await db.team.create({
      data: {
        classId,
        number: i + 1,
        name: `Tim ${i + 1}`,
        productTitle,
        productBrief,
        targetGrade,
        partnerSchool: "SD Mitra Contoh",
        leaderId: idOf(members[0]),
        members: { create: members.map((member, n) => ({ userId: idOf(member), duty: DUTIES[n] })) },
      },
    });
  }
  return db.team.findMany({ where: { classId }, orderBy: { number: "asc" } });
}

async function seedScores(db: Tx, classId: string, idOf: IdOf, lecturerId: string, now: Date) {
  const stages = await db.stage.findMany({ where: { classId, number: { lte: 2 } }, orderBy: { number: "asc" } });
  const indicators = await db.skillIndicator.findMany({ orderBy: { order: "asc" } });
  const scores: Prisma.SkillScoreCreateManyInput[] = [];
  const results: Prisma.SkillStageResultCreateManyInput[] = [];
  const actions: Prisma.ImprovementActionCreateManyInput[] = [];

  for (const student of students) {
    const studentId = idOf(student);
    const peers = students.filter((other) => other.g === student.g && other.n !== student.n);

    stages.forEach((stage, t) => {
      SKILL_KEYS.forEach((skillKey, k) => {
        const own = indicators.filter((indicator) => indicator.skillKey === skillKey);
        const add = (assessorId: string, source: "LECTURER" | "PEER" | "SELF", values: number[]) => {
          own.forEach((indicator, i) =>
            scores.push({ studentId, stageId: stage.id, indicatorId: indicator.id, assessorId, source, score: values[i] }),
          );
          return values;
        };

        const lecturer = add(lecturerId, "LECTURER", spread(student.d[k][t] * 5, 5));
        // Rata-rata sejawat contoh dipecah menjadi nilai bulat tiap rekan.
        const peerTotals = spread(Math.round(student.p[k][t] * 5 * peers.length), peers.length * 5);
        const peerScores = peers.map((peer, i) =>
          add(idOf(peer), "PEER", own.map((_, n) => peerTotals[n * peers.length + i])),
        );
        const self = add(studentId, "SELF", spread(student.u[k][t] * 5, 5));

        const result = computeSkillResult({
          lecturer,
          peers: peerScores,
          expectedPeers: peers.length,
          self,
          target: STAGE_TARGETS[(t + 1) as 1 | 2],
        });
        results.push({
          studentId,
          stageId: stage.id,
          skillKey,
          lecturerAvg: result.lecturerAvg,
          peerAvg: result.peerAvg,
          selfAvg: result.selfAvg,
          finalScore: result.finalScore,
          peerCount: result.peerCount,
          status: result.status,
          metTarget: result.metTarget,
        });
        if (result.needsSupport) {
          const isDone = t === 0;
          actions.push({
            studentId,
            stageId: stage.id,
            skillKey,
            requestedAt: now,
            action: isDone ? "Menuliskan alasan dan bukti untuk setiap keputusan tim." : null,
            visibleAt: isDone ? "Rancangan tahap desain" : null,
            submittedAt: isDone ? now : null,
          });
        }
      });
    });
  }

  await db.skillScore.createMany({ data: scores });
  await db.skillStageResult.createMany({ data: results });
  await db.improvementAction.createMany({ data: actions });
}

async function seedWorks(
  db: Tx,
  classId: string,
  teams: { id: string; number: number }[],
  idOf: IdOf,
  lecturerId: string,
  now: Date,
) {
  const stages = await db.stage.findMany({ where: { classId }, orderBy: { number: "asc" } });
  const indicators = await db.stageIndicator.findMany({ orderBy: { order: "asc" } });
  const aspects = await db.validationAspect.findMany({ orderBy: { order: "asc" } });

  for (const team of teams) {
    const members = students.filter((student) => student.g === team.number);
    for (const stage of stages.slice(0, 2)) {
      const scores = TEAM_STAGE_SCORES[stage.number - 1][team.number - 1];
      const gate = evaluateStageGate(scores);
      await db.teamStageWork.create({
        data: {
          teamId: team.id,
          stageId: stage.id,
          status: resolveWorkStatus({ current: "SUBMITTED", stagePassed: gate.passed, hasOpenHazard: false }),
          tpackContent: "Kesulitan utama siswa dirumuskan dari pengamatan, wawancara guru, dan hasil kerja siswa.",
          tpackPedagogy: "Kegiatan bergerak dari benda nyata ke gambar, lalu ke simbol. Bantuan dikurangi bertahap.",
          tpackTechnology: "Produk cetak dipilih karena gawai di sekolah mitra terbatas.",
          submittedAt: stage.assessmentDueAt && stage.assessmentDueAt < now ? stage.assessmentDueAt : now,
          submittedById: idOf(members[0]),
          aiNotes: {
            create: {
              tool: "Asisten penulisan berbasis AI",
              assistedPart: "Menyusun variasi pertanyaan pembuka",
              verification: "Semua kalimat dibaca ulang dan disesuaikan dengan usia siswa",
            },
          },
          evaluations: {
            create: {
              round: 1,
              evaluatorId: lecturerId,
              percent: gate.percent,
              hasScoreOne: gate.hasScoreOne,
              passed: gate.passed,
              scores: {
                create: indicators
                  .filter((indicator) => indicator.stageNumber === stage.number)
                  .map((indicator, i) => ({ indicatorId: indicator.id, score: scores[i] })),
              },
            },
          },
        },
      });
    }
  }

  // Tim 2 menjadi contoh lengkap: draf Tahap 3 berjalan dan undangan Guru Mitra aktif.
  const team = teams[1];
  const members = students.filter((student) => student.g === 2);
  const stage3 = stages[2];
  const design = await db.teamStageWork.findUniqueOrThrow({
    where: { teamId_stageId: { teamId: team.id, stageId: stages[1].id } },
  });
  await db.revisionEntry.createMany({
    data: [
      {
        workId: design.id,
        source: "PARTNER_TEACHER",
        feedback: "Kegiatan 2 terlalu panjang untuk satu jam pelajaran.",
        decision: "Diterima",
        reason: "Kami membaginya menjadi dua kegiatan pendek agar beban siswa lebih ringan.",
      },
      {
        workId: design.id,
        source: "LECTURER",
        feedback: "Asesmen di halaman 8 belum sesuai dengan tujuan membandingkan pecahan.",
        decision: "Diterima",
        reason: "Soal menyebutkan diganti soal membandingkan, supaya tujuan dan buktinya selaras.",
      },
      {
        workId: design.id,
        source: "PARTNER_TEACHER",
        feedback: "Tambahkan lebih banyak gambar hiasan agar menarik.",
        decision: "Diterima sebagian",
        reason: "Kami menambah gambar benda di pasar. Hiasan tanpa fungsi dapat mengganggu.",
      },
    ],
  });
  const validationScores = [3, 3, 3, 4, 3, 3, 3];
  const validation = evaluateTeacherValidation(validationScores, false);
  await db.productValidation.create({
    data: {
      workId: design.id,
      kind: "LECTURER",
      lecturerId,
      percent: validation.percent,
      category: validation.category,
      scores: { create: aspects.map((aspect, i) => ({ aspectId: aspect.id, score: validationScores[i] })) },
    },
  });

  await db.teamTask.createMany({
    data: [
      "Menulis halaman 1 sampai 4",
      "Menyusun kegiatan melipat dan membandingkan",
      "Menyederhanakan kalimat petunjuk",
      "Mencatat sumber gambar dan teks",
    ].map((title, i) => ({
      teamId: team.id,
      stageId: stage3.id,
      title,
      assigneeId: idOf(members[i]),
      doneAt: i < 2 ? now : null,
    })),
  });
  await db.teamStageWork.create({
    data: {
      teamId: team.id,
      stageId: stage3.id,
      tpackContent:
        "Siswa mengira potongan boleh berbeda ukuran. Enam dari sepuluh gambar saat observasi menunjukkannya.",
      tpackPedagogy:
        "Urutan Bruner: siswa melipat kertas, melihat gambar, lalu menulis lambang pecahan. Bantuan dikurangi bertahap.",
      tpackTechnology:
        "Sekolah hanya punya dua gawai, jadi LKPD cetak lebih tepat. Video contoh melipat dipakai guru sebagai cadangan.",
      invites: {
        create: {
          tokenHash: hashToken(DEMO_TEACHER_TOKEN),
          teacherName: "Bu Ratna",
          school: "SD Mitra Contoh",
          invitedById: lecturerId,
          expiresAt: new Date(now.getTime() + 365 * DAY),
        },
      },
    },
  });

  // Rekan Rani sudah menilai Tahap 3, sehingga penguji dapat mencoba Kirim Tahap.
  const skillIndicators = await db.skillIndicator.findMany();
  await db.skillScore.createMany({
    data: members
      .filter((assessor) => assessor.n !== "Rani")
      .flatMap((assessor, a) =>
        members.flatMap((student) =>
          skillIndicators.map((indicator, i) => ({
            studentId: idOf(student),
            stageId: stage3.id,
            indicatorId: indicator.id,
            assessorId: idOf(assessor),
            source: assessor === student ? ("SELF" as const) : ("PEER" as const),
            score: (i + a) % 4 === 0 ? 4 : 3,
          })),
        ),
      ),
  });
  for (const member of members) await refreshSkillResults(db, idOf(member), stage3.id);

  await db.peerReviewPair.createMany({
    data: teams.map((reviewer, i) => ({
      stageId: stage3.id,
      reviewerTeamId: reviewer.id,
      // Tim 2 menelaah Tim 5, sesuai contoh; polanya tetap satu lingkaran.
      targetTeamId: teams[(i + 3) % teams.length].id,
    })),
  });
}
