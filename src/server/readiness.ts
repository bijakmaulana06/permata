import { evaluateReadiness, facetStatus, type FacetStatus, type UnitProgress } from "@/lib/pedagogy-rules";
import { AccessError } from "./access";
import type { Tx } from "./db";

/** Kemajuan mentah satu mahasiswa pada satu unit, siap dibaca mesin aturan. */
export async function loadUnitProgress(db: Tx, userId: string, unitId: string): Promise<UnitProgress> {
  const unit = await db.unit.findUnique({
    where: { id: unitId },
    include: {
      video: {
        include: {
          segments: {
            orderBy: { order: "asc" },
            include: { watches: { where: { userId } }, question: { include: { progress: { where: { userId } } } } },
          },
          questions: { where: { kind: "CLOSING" }, include: { progress: { where: { userId } } } },
        },
      },
      readings: { include: { marks: { where: { userId } } } },
      forumPosts: { where: { authorId: userId }, take: 1 },
    },
  });
  if (!unit) throw new AccessError(404, "Unit tidak ditemukan.");
  return {
    segments: (unit.video?.segments ?? []).map((segment) => ({
      order: segment.order,
      watched: segment.watches[0]?.completedAt != null,
      question: segment.question?.progress[0]?.status ?? "OPEN",
    })),
    closing: unit.video?.questions[0]?.progress[0]?.status ?? "OPEN",
    readingsDone: unit.readings.length > 0 && unit.readings.every((reading) => reading.marks.length > 0),
    forumQuestionSent: unit.forumPosts.length > 0,
  };
}

/**
 * Hitung ulang status Siap. Wajib dipanggil, di transaksi yang sama, setelah
 * setiap perubahan tontonan, jawaban, bacaan, forum, atau susunan segmen.
 */
export async function refreshUnitReadiness(db: Tx, userId: string, unitId: string, now = new Date()) {
  const readiness = evaluateReadiness(await loadUnitProgress(db, userId, unitId));
  const key = { userId_unitId: { userId, unitId } };
  const previous = await db.unitReadiness.findUnique({ where: key });
  const data = {
    isReady: readiness.isReady,
    readyAt: readiness.isReady ? (previous?.readyAt ?? now) : null,
    reinforcementSegments: readiness.reinforcementSegments,
    closingNeedsGuidance: readiness.closingNeedsGuidance,
  };
  await db.unitReadiness.upsert({ where: key, create: { userId, unitId, ...data }, update: data });
  return readiness;
}

export interface MeetingFacet {
  meetingId: string;
  meetingNumber: number;
  title: string;
  status: FacetStatus;
}

/**
 * Status 16 faset, selalu dihitung dari data terbaru. Pertemuan tuntas bila
 * seluruh unit wajibnya Siap; pertemuan tanpa unit wajib tuntas setelah berlangsung.
 */
export async function getMeetingFacets(
  db: Tx,
  userId: string,
  classId: string,
  now = new Date(),
): Promise<MeetingFacet[]> {
  const meetings = await db.meeting.findMany({
    where: { classId },
    orderBy: { number: "asc" },
    include: {
      units: { where: { isRequired: true }, include: { unit: { include: { readiness: { where: { userId } } } } } },
    },
  });
  return meetings.map((meeting) => {
    const states = meeting.units.map((link) => link.unit.readiness[0]);
    const endsAt = meeting.startsAt && meeting.startsAt.getTime() + meeting.durationMin * 60_000;
    return {
      meetingId: meeting.id,
      meetingNumber: meeting.number,
      title: meeting.title,
      status: facetStatus({
        isOpen: meeting.opensAt !== null && meeting.opensAt <= now,
        isComplete:
          states.length > 0 ? states.every((state) => state?.isReady) : endsAt !== null && endsAt <= now.getTime(),
        needsReinforcement: states.some(
          (state) => state && (state.reinforcementSegments.length > 0 || state.closingNeedsGuidance),
        ),
      }),
    };
  });
}
