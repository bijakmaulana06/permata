import { randomInt } from "node:crypto";
import { z } from "zod";
import { balancedTeams, pairTeamsForReview, shuffle, type Random } from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db, Tx } from "@/server/db";
import { getEditableClass, idSchema, listActiveStudents, lockKey, LONG_TX, notify, requireActiveStudent } from "./scope";
import { refreshStudentsAfterMove } from "./skills";

const secureRandom: Random = () => randomInt(2 ** 32) / 2 ** 32;
const activeMembers = { where: { leftAt: null }, orderBy: { joinedAt: "asc" } } as const;

/** Semua perubahan susunan tim di satu kelas berjalan bergiliran. */
const lockTeams = (tx: Tx, classId: string) => lockKey(tx, `tim:${classId}`);

export async function getTeamBoard(db: Db, user: CurrentUser, classId: string) {
  const classroom = await getStaffClass(db, user, classId);
  const [students, teams, stages, moves] = await Promise.all([
    listActiveStudents(db, classId),
    db.team.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: { members: { ...activeMembers, include: { user: { select: { id: true, name: true, email: true } } } } },
    }),
    db.stage.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: {
        reviewPairs: {
          include: {
            reviewerTeam: { select: { number: true, name: true } },
            targetTeam: { select: { name: true } },
            reviews: { orderBy: { createdAt: "asc" }, include: { author: { select: { name: true } } } },
          },
        },
      },
    }),
    db.teamMembership.findMany({
      where: { team: { classId }, leftAt: { not: null } },
      orderBy: { leftAt: "desc" },
      take: 20,
      include: { team: { select: { name: true } }, user: { select: { name: true } } },
    }),
  ]);
  return {
    classroom,
    unassigned: students.filter((student) => !student.team).map(({ id, name }) => ({ id, name })),
    studentCount: students.length,
    teams: teams.map((team) => ({
      id: team.id,
      number: team.number,
      name: team.name,
      leaderId: team.leaderId,
      productTitle: team.productTitle,
      members: team.members.map(({ user: member, duty }) => ({
        id: member.id,
        name: member.name ?? member.email,
        duty,
      })),
    })),
    stages: stages.map((stage) => ({
      id: stage.id,
      number: stage.number,
      name: stage.name,
      pairs: stage.reviewPairs
        .toSorted((a, b) => a.reviewerTeam.number - b.reviewerTeam.number)
        .map((pair) => ({
          id: pair.id,
          reviewer: pair.reviewerTeam.name,
          target: pair.targetTeam.name,
          reviews: pair.reviews.map((review) => ({
            id: review.id,
            author: review.author.name ?? "Tanpa nama",
            praise: review.praise,
            suggestion: review.suggestion,
          })),
        })),
    })),
    moves: moves.map((move) => ({
      id: move.id,
      student: move.user.name ?? "Tanpa nama",
      team: move.team.name,
      leftAt: move.leftAt!,
      note: move.moveNote,
    })),
  };
}

/** Menutup keanggotaan lama dan membuka yang baru. Skor 4C tidak ikut disentuh. */
async function changeTeam(
  tx: Tx,
  input: { classId: string; studentId: string; toTeamId: string | null; movedById: string; note: string; now: Date },
): Promise<string[]> {
  const { classId, studentId, toTeamId, movedById, note, now } = input;
  const current = await tx.teamMembership.findMany({ where: { userId: studentId, leftAt: null, team: { classId } } });
  if (current.length === 1 && current[0].teamId === toTeamId) return [];
  const oldTeamIds = current.map((row) => row.teamId).filter((id) => id !== toTeamId);
  await tx.teamMembership.updateMany({
    where: { userId: studentId, leftAt: null, teamId: { in: oldTeamIds } },
    data: { leftAt: now, movedById, moveNote: note },
  });
  await tx.team.updateMany({ where: { id: { in: oldTeamIds }, leaderId: studentId }, data: { leaderId: null } });
  // Tugas yang belum selesai kembali menjadi milik tim lama.
  await tx.teamTask.updateMany({
    where: { teamId: { in: oldTeamIds }, assigneeId: studentId, doneAt: null },
    data: { assigneeId: null },
  });
  if (toTeamId && !current.some((row) => row.teamId === toTeamId)) {
    await tx.teamMembership.create({
      data: { teamId: toTeamId, userId: studentId, joinedAt: now, movedById, moveNote: note },
    });
  }
  return [...oldTeamIds, ...(toTeamId ? [toTeamId] : [])];
}

/** Perpindahan mengubah jumlah sejawat, jadi seluruh anggota tim terkait dihitung ulang. */
async function recomputeTeams(tx: Tx, classId: string, teamIds: Iterable<string>, movedIds: readonly string[]) {
  const members = await tx.teamMembership.findMany({
    where: { teamId: { in: [...teamIds] }, leftAt: null },
    select: { userId: true },
  });
  await refreshStudentsAfterMove(tx, classId, [...new Set([...movedIds, ...members.map((row) => row.userId)])]);
}

export const formTeamsSchema = z.object({
  teamCount: z.number().int().min(1).max(40),
  mode: z.enum(["UNASSIGNED", "ALL"]),
});

export async function formTeams(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof formTeamsSchema>,
  options: { now?: Date; random?: Random } = {},
): Promise<{ moved: number; teamCount: number }> {
  const { now = new Date(), random = secureRandom } = options;
  await getEditableClass(db, user, classId);
  return db.$transaction(async (tx) => {
    await lockTeams(tx, classId);
    const students = await listActiveStudents(tx, classId);
    if (students.length < input.teamCount) {
      throw new AccessError(422, `Ada ${students.length} mahasiswa, tidak cukup untuk ${input.teamCount} tim.`);
    }
    const existing = await tx.team.findMany({ where: { classId }, orderBy: { number: "asc" } });
    if (input.mode === "UNASSIGNED" && existing.length > input.teamCount) {
      throw new AccessError(422, `Kelas ini sudah punya ${existing.length} tim. Isi jumlah yang sama atau lebih.`);
    }
    for (let number = 1; number <= input.teamCount; number += 1) {
      if (!existing.some((team) => team.number === number)) {
        existing.push(await tx.team.create({ data: { classId, number, name: `Tim ${number}` } }));
      }
    }
    const teams = existing.toSorted((a, b) => a.number - b.number).slice(0, input.teamCount);

    const assignment = new Map<string, string>();
    if (input.mode === "ALL") {
      balancedTeams(
        students.map((student) => student.id),
        input.teamCount,
        random,
      ).forEach((ids, i) => ids.forEach((id) => assignment.set(id, teams[i].id)));
    } else {
      const sizes = new Map(teams.map((team) => [team.id, students.filter((s) => s.team?.id === team.id).length]));
      const waiting = students.filter((student) => !student.team).map((student) => student.id);
      for (const id of shuffle(waiting, random)) {
        const [smallest] = [...sizes].reduce((min, item) => (item[1] < min[1] ? item : min));
        assignment.set(id, smallest);
        sizes.set(smallest, sizes.get(smallest)! + 1);
      }
    }

    const touched = new Set<string>();
    const moved: string[] = [];
    for (const [studentId, toTeamId] of assignment) {
      const changed = await changeTeam(tx, {
        classId,
        studentId,
        toTeamId,
        movedById: user.id,
        note: "Pembagian acak-seimbang",
        now,
      });
      if (changed.length > 0) moved.push(studentId);
      changed.forEach((id) => touched.add(id));
    }
    for (const team of teams) {
      const fresh = await tx.team.findUniqueOrThrow({ where: { id: team.id }, include: { members: activeMembers } });
      if (!fresh.leaderId && fresh.members[0]) {
        await tx.team.update({ where: { id: team.id }, data: { leaderId: fresh.members[0].userId } });
      }
    }
    await recomputeTeams(tx, classId, touched, moved);
    for (const team of teams) {
      await notify(
        tx,
        moved.filter((id) => assignment.get(id) === team.id),
        { title: `Anda bergabung dengan ${team.name}`, body: "Buka ruang tim untuk melihat anggota dan tugas.", href: "/mahasiswa/tim" },
      );
    }
    return { moved: moved.length, teamCount: input.teamCount };
  }, LONG_TX);
}

export const moveStudentSchema = z.object({
  studentId: idSchema,
  toTeamId: idSchema.nullable(),
  note: z.string().trim().min(3).max(400),
});

export async function moveStudent(
  db: Db,
  user: CurrentUser,
  classId: string,
  input: z.infer<typeof moveStudentSchema>,
  now = new Date(),
) {
  await getEditableClass(db, user, classId);
  await db.$transaction(async (tx) => {
    await lockTeams(tx, classId);
    const student = await requireActiveStudent(tx, classId, input.studentId);
    const team = input.toTeamId ? await tx.team.findFirst({ where: { id: input.toTeamId, classId } }) : null;
    if (input.toTeamId && !team) throw new AccessError(404, "Tim tujuan tidak ditemukan di kelas ini.");
    const touched = await changeTeam(tx, {
      classId,
      studentId: student.id,
      toTeamId: input.toTeamId,
      movedById: user.id,
      note: input.note,
      now,
    });
    if (touched.length === 0) throw new AccessError(409, `${student.name} sudah berada di tim itu.`);
    await recomputeTeams(tx, classId, touched, [student.id]);
    await notify(tx, [student.id], {
      title: team ? `Anda dipindahkan ke ${team.name}` : "Anda dikeluarkan dari tim",
      body: `${input.note} Skor 4C Anda tetap tersimpan.`,
      href: "/mahasiswa/tim",
    });
  }, LONG_TX);
}

export const teamDetailsSchema = z.object({
  teamId: idSchema,
  name: z.string().trim().min(1).max(80),
  leaderId: idSchema.nullable(),
});

export async function saveTeam(db: Db, user: CurrentUser, classId: string, input: z.infer<typeof teamDetailsSchema>) {
  await getEditableClass(db, user, classId);
  await db.$transaction(async (tx) => {
    await lockTeams(tx, classId);
    const team = await tx.team.findFirst({ where: { id: input.teamId, classId }, include: { members: activeMembers } });
    if (!team) throw new AccessError(404, "Tim tidak ditemukan di kelas ini.");
    if (input.leaderId && !team.members.some((member) => member.userId === input.leaderId)) {
      throw new AccessError(422, "Ketua harus anggota aktif tim ini.");
    }
    await tx.team.update({ where: { id: team.id }, data: { name: input.name, leaderId: input.leaderId } });
  });
}

/** Memasangkan tim secara silang. Pasangan yang sudah menerima telaah tidak diacak ulang. */
export async function pairReviews(
  db: Db,
  user: CurrentUser,
  classId: string,
  stageId: string,
  random: Random = secureRandom,
): Promise<number> {
  await getEditableClass(db, user, classId);
  return db.$transaction(async (tx) => {
    await lockTeams(tx, classId);
    const stage = await tx.stage.findFirst({ where: { id: stageId, classId } });
    if (!stage) throw new AccessError(404, "Tahap tidak ditemukan di kelas ini.");
    // Kunci baris menahan telaah baru sampai pasangan selesai diganti.
    await tx.$executeRaw`SELECT 1 FROM "PeerReviewPair" WHERE "stageId" = ${stageId} FOR UPDATE`;
    if ((await tx.peerReview.count({ where: { pair: { stageId } } })) > 0) {
      throw new AccessError(409, "Telaah sudah mulai masuk, jadi pasangan tahap ini tidak dapat diacak ulang.");
    }
    const teams = await tx.team.findMany({
      where: { classId, members: { some: { leftAt: null } } },
      include: { members: activeMembers },
    });
    if (teams.length < 2) throw new AccessError(422, "Telaah silang memerlukan sedikitnya dua tim yang beranggota.");
    const pairs = pairTeamsForReview(
      teams.map((team) => team.id),
      random,
    );
    await tx.peerReviewPair.deleteMany({ where: { stageId } });
    await tx.peerReviewPair.createMany({ data: pairs.map((pair) => ({ ...pair, stageId })) });
    await notify(
      tx,
      teams.flatMap((team) => team.members.map((member) => member.userId)),
      {
        title: `Pasangan telaah Tahap ${stage.number} siap`,
        body: "Buka ruang tim untuk memberi pujian dan saran kepada tim yang Anda telaah.",
        href: "/mahasiswa/tim",
      },
    );
    return pairs.length;
  });
}
