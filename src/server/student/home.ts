import type { SkillKey } from "@/generated/prisma/enums";
import { isWorkEditable } from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStudentClass } from "@/server/class-access";
import type { Db } from "@/server/db";
import { getMeetingFacets, loadUnitProgress } from "@/server/readiness";
import { unitOpening } from "./learning";
import { ensureWork, getActiveTeam, loadSubmissionInput } from "./team-access";
import { nextUnitStep, STEP_HASH, type UnitStep } from "./unit-step";

export interface StudentTask {
  key: string;
  title: string;
  detail: string;
  href: string;
  action: string;
  dueAt: Date | null;
  isUrgent?: boolean;
}

function describeStep(step: UnitStep, segments: number): { title: string; action: string } | null {
  switch (step.kind) {
    case "WATCH":
      return { title: `Putar segmen ${step.order} dari ${segments}`, action: `Lanjutkan segmen ${step.order}` };
    case "ANSWER":
      return { title: `Jawab soal segmen ${step.order}`, action: "Jawab soal" };
    case "CLOSING":
      return { title: "Jawab soal penutup", action: "Jawab soal penutup" };
    case "READ":
      return { title: "Baca dan tandai bacaan unit", action: "Buka bacaan" };
    case "FORUM":
      return { title: "Kirim satu pertanyaan ke forum", action: "Tulis pertanyaan" };
    case "DONE":
      return null;
  }
}

/**
 * Semua tugas terbuka, tugas pertama menjadi "Tugas berikutnya". Urutannya:
 * keselamatan siswa, persiapan kelas, permintaan perbaikan, lalu kerja tim.
 */
export async function getStudentTasks(db: Db, user: CurrentUser, classId: string, now = new Date()) {
  const classroom = await getStudentClass(db, user, classId);
  if (classroom.archivedAt) return [];
  const urgent: StudentTask[] = [];
  const learning: StudentTask[] = [];
  const repair: StudentTask[] = [];
  const teamwork: StudentTask[] = [];

  const units = await db.unit.findMany({
    where: { classId, meetings: { some: { isRequired: true } } },
    include: { meetings: { include: { meeting: true } }, readiness: { where: { userId: user.id } } },
  });
  const pending = units
    .filter((unit) => !unit.readiness[0]?.isReady && unitOpening(unit.meetings, now).isOpen)
    .map((unit) => ({ unit, meeting: unit.meetings.find((link) => link.isRequired)!.meeting }))
    // Kelas terdekat yang belum berlangsung lebih dulu, lalu yang terlewat.
    .sort((a, b) => {
      const isPast = (item: typeof a) => Number(item.meeting.startsAt !== null && item.meeting.startsAt <= now);
      return isPast(a) - isPast(b) || a.meeting.number - b.meeting.number;
    });
  for (const { unit, meeting } of pending) {
    const progress = await loadUnitProgress(db, user.id, unit.id);
    const step = nextUnitStep(progress);
    const text = describeStep(step, progress.segments.length);
    if (!text) continue;
    learning.push({
      key: `unit-${unit.number}`,
      ...text,
      detail: `Unit ${unit.number}, ${unit.title}`,
      href: `/mahasiswa/belajar/${unit.number}${STEP_HASH[step.kind]}`,
      dueAt: meeting.startsAt,
    });
  }

  const actions = await db.improvementAction.findMany({
    where: { studentId: user.id, submittedAt: null, stage: { classId } },
    include: { stage: true, skill: true },
    orderBy: { stage: { number: "desc" } },
  });
  for (const action of actions) {
    repair.push({
      key: `perbaikan-${action.id}`,
      title: `Tulis tindakan perbaikan untuk ${action.skill.name.toLowerCase()}`,
      detail: action.requestNote ? "Diminta dosen Anda" : `Skor tahap ${action.stage.number} masih di bawah target`,
      href: `/mahasiswa/portofolio?keterampilan=${skillSlug(action.skillKey)}#perbaikan`,
      action: "Tulis tindakan",
      dueAt: null,
    });
  }

  const team = await getActiveTeam(db, user, classId);
  if (team) {
    const stages = await db.stage.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: { works: { where: { teamId: team.id } } },
    });
    // Bahaya materi pada tahap mana pun didahulukan.
    for (const stage of stages.filter((item) => item.works[0]?.status === "EMERGENCY_REVISION")) {
      urgent.push({
        key: `darurat-${stage.number}`,
        title: "Perbaiki materi yang membahayakan siswa",
        detail: `Tahap ${stage.number}, ${stage.name}. Guru mitra meminta revisi darurat.`,
        href: `/mahasiswa/tim?tahap=${stage.number}`,
        action: "Buka ruang tim",
        dueAt: null,
        isUrgent: true,
      });
    }
    const stage = stages.find(
      (item, i) => (i === 0 || stages[i - 1].works[0]?.status === "PASSED") && item.works[0]?.status !== "PASSED",
    );
    if (stage) teamwork.push(...(await stageTasks(db, user, team, stage, now)));
  }
  return [...urgent, ...learning, ...repair, ...teamwork];
}

async function stageTasks(
  db: Db,
  user: CurrentUser,
  team: { id: string; members: unknown[] },
  stage: { id: string; classId: string; number: number; name: string; assessmentDueAt: Date | null },
  now: Date,
): Promise<StudentTask[]> {
  const work = await ensureWork(db, team.id, stage);
  const base = { dueAt: stage.assessmentDueAt && stage.assessmentDueAt > now ? stage.assessmentDueAt : null };
  const href = `/mahasiswa/tim?tahap=${stage.number}`;
  const tasks: StudentTask[] = [];
  if (work.status === "REVISION_REQUESTED") {
    tasks.push({
      ...base,
      key: "revisi",
      title: `Perbaiki produk tahap ${stage.number}`,
      detail: "Dosen meminta perbaikan sebelum tim melanjutkan",
      href,
      action: "Lihat catatan dosen",
    });
  }
  if (isWorkEditable(work.status)) {
    const own = await db.teamTask.findMany({
      where: { teamId: team.id, stageId: stage.id, assigneeId: user.id, doneAt: null },
      orderBy: { id: "asc" },
    });
    for (const task of own) {
      tasks.push({
        ...base,
        key: `tugas-${task.id}`,
        title: task.title,
        detail: `Bagian Anda untuk tahap ${stage.number}, ${stage.name}`,
        href: `${href}#tugas`,
        action: "Buka tugas tim",
      });
    }
  }
  const pair = await db.peerReviewPair.findUnique({
    where: { stageId_reviewerTeamId: { stageId: stage.id, reviewerTeamId: team.id } },
    include: { targetTeam: true, reviews: { where: { authorId: user.id } } },
  });
  if (pair && pair.reviews.length === 0) {
    tasks.push({
      ...base,
      key: "telaah",
      title: `Telaah produk ${pair.targetTeam.name}`,
      detail: "Tulis satu pujian dan satu saran yang spesifik",
      href: `${href}#telaah`,
      action: "Tulis telaah",
    });
  }
  if (isWorkEditable(work.status)) {
    const input = await loadSubmissionInput(db, work.id);
    const isAssessed =
      input.selfAssessedIds.includes(user.id) &&
      input.peerAssessments.filter((item) => item.assessorId === user.id).length === team.members.length - 1;
    if (!isAssessed) {
      tasks.push({
        ...base,
        key: "penilaian",
        title: `Isi penilaian diri dan sejawat tahap ${stage.number}`,
        detail: "Wajib lengkap sebelum tim dapat mengirim tahap ini",
        href: `/mahasiswa/portofolio/penilaian/${stage.number}`,
        action: "Isi penilaian",
      });
    }
  }
  return tasks;
}

export const SKILL_SLUGS: Record<SkillKey, string> = {
  CRITICAL_THINKING: "berpikir-kritis",
  CREATIVITY: "kreativitas",
  COMMUNICATION: "komunikasi",
  COLLABORATION: "kolaborasi",
};
export const skillSlug = (key: SkillKey) => SKILL_SLUGS[key];

export async function getHome(db: Db, user: CurrentUser, classId: string, now = new Date()) {
  const [tasks, facets, stages] = await Promise.all([
    getStudentTasks(db, user, classId, now),
    getMeetingFacets(db, user.id, classId, now),
    db.stage.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: { meetings: { orderBy: { number: "asc" } } },
    }),
  ]);
  const meetings = stages.flatMap((stage) => stage.meetings);
  const upcoming = meetings.find(
    (meeting) => meeting.startsAt && meeting.startsAt.getTime() + meeting.durationMin * 60_000 > now.getTime(),
  );
  return {
    tasks,
    facets: facets.map(({ meetingNumber, title, status }) => ({ meetingNumber, title, status })),
    upcoming: upcoming
      ? { number: upcoming.number, shortTitle: upcoming.shortTitle, startsAt: upcoming.startsAt }
      : null,
    stages: stages.map((stage) => ({
      number: stage.number,
      name: stage.name,
      deliverable: stage.deliverable,
      meetings: stage.meetings.map((meeting) => ({
        number: meeting.number,
        shortTitle: meeting.shortTitle,
        startsAt: meeting.startsAt,
        status: facets.find((facet) => facet.meetingNumber === meeting.number)!.status,
      })),
    })),
  };
}
export type HomeView = Awaited<ReturnType<typeof getHome>>;

export async function getMeeting(db: Db, user: CurrentUser, classId: string, number: number, now = new Date()) {
  await getStudentClass(db, user, classId);
  const meeting = await db.meeting.findUnique({
    where: { classId_number: { classId, number } },
    include: {
      stage: true,
      activities: { include: { phases: { orderBy: { number: "asc" } } } },
      agenda: { orderBy: { order: "asc" } },
      units: {
        orderBy: { unit: { number: "asc" } },
        include: { unit: { include: { readiness: { where: { userId: user.id } } } } },
      },
    },
  });
  if (!meeting) throw new AccessError(404, "Pertemuan tidak ditemukan.");
  const facets = await getMeetingFacets(db, user.id, classId, now);
  const neighbor = (n: number) => {
    const facet = facets.find((item) => item.meetingNumber === n);
    return facet ? { number: n, title: facet.title } : null;
  };
  return {
    number: meeting.number,
    title: meeting.title,
    objective: meeting.objective,
    output: meeting.output,
    materialNote: meeting.materialNote,
    note: meeting.note,
    durationMin: meeting.durationMin,
    startsAt: meeting.startsAt,
    opensAt: meeting.opensAt,
    status: facets.find((facet) => facet.meetingNumber === number)!.status,
    facets: facets.map(({ meetingNumber, title, status }) => ({ meetingNumber, title, status })),
    stage: { number: meeting.stage.number, name: meeting.stage.name },
    activities: (["BEFORE", "DURING", "AFTER"] as const).flatMap((moment) => {
      const item = meeting.activities.find((activity) => activity.moment === moment);
      return item
        ? [
            {
              moment,
              label: item.label,
              description: item.description,
              tools: item.tools,
              skills: item.skills,
              phases: item.phases.map((phase) => ({ number: phase.number, name: phase.name })),
            },
          ]
        : [];
    }),
    agenda: meeting.agenda.map(({ title, description, minutes }) => ({ title, description, minutes })),
    units: meeting.units.map((link) => ({
      number: link.unit.number,
      title: link.unit.title,
      isRequired: link.isRequired,
      isReady: link.unit.readiness[0]?.isReady ?? false,
    })),
    previous: neighbor(number - 1),
    next: neighbor(number + 1),
  };
}
export type MeetingView = Awaited<ReturnType<typeof getMeeting>>;
