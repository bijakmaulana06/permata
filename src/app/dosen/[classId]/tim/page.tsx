import type { Metadata } from "next";
import Link from "next/link";
import { FormTeams, ReviewPairs, TeamGrid } from "@/components/dosen/teams";
import { Empty, PageHead, Section } from "@/components/dosen/ui";
import { getDb } from "@/server/db";
import { formatWibShort } from "@/server/lecturer/format";
import { getTeamBoard } from "@/server/lecturer/teams";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Tim" };

export default async function TeamsPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const user = await getLecturer();
  const board = await loadPage(() => getTeamBoard(getDb(), user, classId));
  const isArchived = board.classroom.archivedAt !== null;
  const activeTeams = board.teams.filter((team) => team.members.length > 0);

  if (board.studentCount === 0) {
    return (
      <>
        <PageHead title="Tim" />
        <Empty
          title="Belum ada mahasiswa"
          action={
            <Link href={`/dosen/${classId}/pengaturan`} className="button-primary">
              Undang mahasiswa
            </Link>
          }
        >
          Tim dapat dibentuk setelah mahasiswa bergabung ke kelas.
        </Empty>
      </>
    );
  }
  return (
    <>
      <PageHead
        title={activeTeams.length === 0 ? "Bentuk tim pertama" : `${activeTeams.length} tim, ${board.studentCount} mahasiswa`}
        tools={
          !isArchived && (
            <FormTeams
              classId={classId}
              studentCount={board.studentCount}
              unassigned={board.unassigned.length}
              teamCount={activeTeams.length}
            />
          )
        }
      >
        Tim dibagi acak dan merata. Anda dapat memindahkan mahasiswa kapan saja tanpa mengubah skor 4C mereka.
      </PageHead>
      <TeamGrid classId={classId} teams={board.teams} unassigned={board.unassigned} disabled={isArchived} />
      <Section title="Telaah antartim" note="Setiap tim menelaah produk satu tim lain. Nama penelaah hanya terlihat oleh Dosen.">
        <ReviewPairs classId={classId} stages={board.stages} canPair={!isArchived && activeTeams.length > 1} />
      </Section>
      {board.moves.length > 0 && (
        <Section title="Riwayat perpindahan">
          <ul className="border-y border-line">
            {board.moves.map((move) => (
              <li key={move.id} className="grid gap-x-6 border-t border-line py-2.5 first:border-0 sm:grid-cols-[14rem_1fr]">
                <span className="text-sm text-ink-soft tabular-nums">{formatWibShort(move.leftAt)}</span>
                <span>
                  <strong>{move.student}</strong> keluar dari {move.team}
                  {move.note && <span className="text-ink-soft">. {move.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}
