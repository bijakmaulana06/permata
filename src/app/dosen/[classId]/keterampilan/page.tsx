import type { Metadata } from "next";
import Link from "next/link";
import { SkillChart } from "@/components/dosen/skill-chart";
import { BulkFinalize, ScoreForm, SkillRoster, SupportList } from "@/components/dosen/skills";
import { Empty, LinkTabs, PageHead, Section } from "@/components/dosen/ui";
import { getDb } from "@/server/db";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import { getScoreSheet, getSkillBoard } from "@/server/lecturer/skills";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Keterampilan 4C" };

export default async function SkillsPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ tahap?: string; mahasiswa?: string }>;
}) {
  const { classId } = await params;
  const { tahap, mahasiswa } = await searchParams;
  const user = await getLecturer();
  const db = getDb();
  const board = await loadPage(() => getSkillBoard(db, user, classId, Number(tahap) || undefined));
  const { stage, students } = board;
  const path = `/dosen/${classId}/keterampilan`;
  const base = `${path}?tahap=${stage.number}`;
  const isArchived = board.classroom.archivedAt !== null;
  const skills = board.distribution.map(({ key, name }) => ({ key, name }));
  const target = formatNumber(stage.target, 1);
  const stageTabs = (
    <LinkTabs
      label="Tahap"
      items={board.stages.map((row) => ({
        href: `${path}?tahap=${row.number}${mahasiswa ? `&mahasiswa=${encodeURIComponent(mahasiswa)}` : ""}`,
        label: `Tahap ${row.number}, ${row.name}`,
        active: row.number === stage.number,
      }))}
    />
  );

  if (students.length === 0) {
    return (
      <>
        <PageHead title="Keterampilan 4C" />
        <Empty
          title="Belum ada mahasiswa"
          action={
            <Link href={`/dosen/${classId}/pengaturan`} className="button-primary">
              Undang mahasiswa
            </Link>
          }
        >
          Skor 4C dapat diisi setelah mahasiswa bergabung ke kelas.
        </Empty>
      </>
    );
  }

  if (mahasiswa) {
    const sheet = await loadPage(() => getScoreSheet(db, user, classId, stage.number, mahasiswa));
    const index = students.findIndex((student) => student.id === mahasiswa);
    const student = students[index];
    const next = students[index + 1];
    return (
      <>
        <PageHead title={`Nilai ${sheet.student.name}`}>
          {student.team?.name ?? "Belum memiliki tim"}. Target tahap {stage.number} adalah {target}.{" "}
          <Link href={base} className="font-semibold text-ink underline underline-offset-4">
            Kembali ke seluruh kelas
          </Link>
        </PageHead>
        <div className="mb-6">{stageTabs}</div>
        <div className="grid items-start gap-x-10 lg:grid-cols-[13rem_1fr]">
          <nav
            aria-label="Mahasiswa"
            className="hidden max-h-[calc(100dvh-7rem-var(--demo-bar,0px))] overflow-y-auto border-y border-line lg:sticky lg:top-20 lg:block"
          >
            <ul>
              {students.map((row) => {
                const scored = row.skills.filter((cell) => cell.lecturerAvg !== null).length;
                return (
                  <li key={row.id}>
                    <Link
                      href={`${base}&mahasiswa=${row.id}`}
                      aria-current={row.id === mahasiswa ? "page" : undefined}
                      className="flex min-h-11 items-center justify-between gap-2 rounded px-2 text-sm hover:bg-surface aria-[current=page]:bg-ink aria-[current=page]:font-semibold aria-[current=page]:text-white"
                    >
                      <span className="truncate">{row.name}</span>
                      <span className="shrink-0 tabular-nums">
                        {scored}/{row.skills.length}
                        <span className="sr-only"> keterampilan dinilai</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <ScoreForm
            key={`${stage.id}-${mahasiswa}`}
            classId={classId}
            sheet={sheet}
            results={student.skills}
            target={stage.target}
            dueNote={
              stage.assessmentDueAt
                ? `Skor dapat ditetapkan setelah tenggat ${formatWibShort(stage.assessmentDueAt)} bila sejawat belum lengkap.`
                : "Atur tenggat penilaian di Pengaturan agar skor dapat ditetapkan bila sejawat belum lengkap."
            }
            nextHref={next ? `${base}&mahasiswa=${next.id}` : null}
            disabled={isArchived}
          />
        </div>
      </>
    );
  }

  const achieved = board.distribution.filter((row) => row.mastery.achieved).length;
  const finalizable = students.reduce((sum, student) => sum + student.skills.filter((cell) => cell.canFinalize).length, 0);
  const levels = await db.skillLevel.findMany({
    where: { skill: { key: skills[0].key } },
    orderBy: { score: "asc" },
    select: { label: true },
  });

  return (
    <>
      <PageHead title={`${achieved} dari ${skills.length} keterampilan sudah tuntas di kelas ini`}>
        Tuntas bila sedikitnya 75% mahasiswa mencapai target {target}. Skor akhir memakai 60% Dosen dan 40% sejawat.
        {stage.assessmentDueAt && ` Tenggat penilaian ${formatWibShort(stage.assessmentDueAt)}.`}
      </PageHead>
      <div className="mb-6">{stageTabs}</div>
      <SkillChart rows={board.distribution} levelNames={levels.map((level) => level.label)} target={target} />
      <Section
        title="Skor mahasiswa"
        note="Pilih nama untuk mengisi atau memeriksa skornya."
        tools={!isArchived && <BulkFinalize key={stage.id} classId={classId} stageId={stage.id} count={finalizable} />}
      >
        <SkillRoster key={stage.id} base={base} students={students} skills={skills} />
      </Section>
      <Section title="Perlu Didampingi" note="Terisi otomatis dari skor akhir di bawah target.">
        <SupportList
          key={stage.id}
          classId={classId}
          base={base}
          stageId={stage.id}
          students={students}
          skills={skills}
          disabled={isArchived}
        />
      </Section>
    </>
  );
}
