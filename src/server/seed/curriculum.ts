import { STAGE_TARGETS } from "@/lib/pedagogy-rules";
import type { Tx } from "@/server/db";
import { MEETINGS, STAGES, UNITS } from "./content";

const DAY = 86_400_000;

export interface CurriculumSchedule {
  /** Waktu mulai kelas untuk setiap nomor pertemuan. Kosong berarti belum dijadwalkan. */
  startsAt?: (meetingNumber: number) => Date;
  /** Materi dibuka sekian hari sebelum kelas. */
  openDaysBefore?: number;
}

/** Menyalin 4 tahap, 16 pertemuan, dan 12 unit ke satu kelas. */
export async function seedCurriculum(db: Tx, classId: string, schedule: CurriculumSchedule = {}) {
  const { startsAt, openDaysBefore = 7 } = schedule;

  await db.stage.createMany({
    data: STAGES.map(({ lastMeeting, ...stage }) => ({
      ...stage,
      classId,
      target: STAGE_TARGETS[stage.number],
      // Tenggat penilaian: tiga hari setelah pertemuan terakhir tahap itu.
      assessmentDueAt: startsAt ? new Date(startsAt(lastMeeting).getTime() + 3 * DAY) : null,
    })),
  });
  const stages = new Map((await db.stage.findMany({ where: { classId } })).map((row) => [row.number, row.id]));

  const unitIds = new Map<number, string>();
  for (const unit of UNITS) {
    const created = await db.unit.create({
      data: {
        classId,
        number: unit.number,
        title: unit.title,
        description: unit.description,
        fieldTask: unit.fieldTask,
        readings: {
          create: {
            title: unit.reading.title,
            body: unit.reading.body,
            discussionQuestion: unit.reading.question,
            references: unit.reading.references,
          },
        },
        video: { create: { source: "CAPTION_BOARD", durationSec: unit.durationSec } },
      },
      include: { video: true },
    });
    unitIds.set(unit.number, created.id);
    const videoId = created.video!.id;

    for (const { question, ...segment } of unit.segments) {
      await db.videoSegment.create({
        data: {
          ...segment,
          videoId,
          question: {
            create: { videoId, kind: "SEGMENT", prompt: question.prompt, options: { create: question.options } },
          },
        },
      });
    }
    await db.question.create({
      data: {
        videoId,
        kind: "CLOSING",
        prompt: unit.closing.prompt,
        options: { create: unit.closing.options },
      },
    });
  }

  for (const { stageNumber, activities, agenda, units, ...meeting } of MEETINGS) {
    const start = startsAt?.(meeting.number) ?? null;
    await db.meeting.create({
      data: {
        ...meeting,
        classId,
        stageId: stages.get(stageNumber)!,
        startsAt: start,
        opensAt: start && new Date(start.getTime() - openDaysBefore * DAY),
        activities: {
          create: activities.map((activity) => ({
            ...activity,
            phases: {
              connect: { BEFORE: [1, 2], DURING: [3, 4, 5], AFTER: [6] }[activity.moment].map((number) => ({
                number,
              })),
            },
          })),
        },
        agenda: {
          create: agenda.map(([title, description, minutes], i) => ({ order: i + 1, title, description, minutes })),
        },
        units: {
          create: [
            ...units.required.map((n) => ({ unitId: unitIds.get(n)!, isRequired: true })),
            ...units.review.map((n) => ({ unitId: unitIds.get(n)!, isRequired: false })),
          ],
        },
      },
    });
  }
}
