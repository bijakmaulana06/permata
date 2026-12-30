import type { Metadata } from "next";
import Link from "next/link";
import {
  AgendaEditor,
  MeetingPicker,
  NotificationList,
  OpeningPlanner,
  ReminderPanel,
  Roster,
} from "@/components/dosen/readiness";
import { Empty, PageHead, Section } from "@/components/dosen/ui";
import { formatWib } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { getEnv, isEmailEnabled } from "@/server/env";
import { getSettings } from "@/server/settings";
import { formatWibShort } from "@/server/lecturer/format";
import { getReadinessBoard } from "@/server/lecturer/readiness-board";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Kesiapan kelas" };

export default async function ReadinessPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ pertemuan?: string }>;
}) {
  const { classId } = await params;
  const { pertemuan } = await searchParams;
  const user = await getLecturer();
  const db = getDb();
  const [board, notifications] = await Promise.all([
    loadPage(() => getReadinessBoard(db, user, classId, { meetingNumber: Number(pertemuan) || undefined })),
    db.notification.findMany({ where: { userId: user.id, readAt: null }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  const { meeting, students, classroom, lastReminder } = board;
  const base = `/dosen/${classId}`;
  const waiting = students.filter((student) => !student.isReady);
  const reinforce = students.filter((student) => student.isReady && student.reinforcement.length > 0).length;
  const readyCount = students.length - waiting.length;
  const isArchived = classroom.archivedAt !== null;
  const started = meeting.startsAt !== null && meeting.startsAt <= board.now;
  const isOpen = meeting.opensAt !== null && meeting.opensAt <= board.now;
  const needsPreparation = board.requiredUnits.length > 0;

  return (
    <>
      <PageHead
        title={
          students.length === 0
            ? "Belum ada mahasiswa di kelas ini"
            : needsPreparation
              ? `${readyCount} dari ${students.length} mahasiswa sudah siap`
              : `Pertemuan ${meeting.number} tidak meminta persiapan unit`
        }
        tools={
          <MeetingPicker
            base={`${base}/kesiapan`}
            current={meeting.number}
            meetings={board.meetings.map(({ number, shortTitle }) => ({ number, title: shortTitle }))}
          />
        }
      >
        <p>
          Pertemuan {meeting.number}, {meeting.title}.{" "}
          {meeting.startsAt ? `${started ? "Kelas dimulai" : "Kelas akan dimulai"} ${formatWib(meeting.startsAt)} WIB.` : "Tanggal kelas belum diatur."}
        </p>
        {reinforce > 0 && <p>{reinforce} dari mereka yang siap masih perlu penguatan pada segmen tertentu.</p>}
      </PageHead>
      <NotificationList items={notifications.map(({ id, title, body }) => ({ id, title, body }))} />

      {board.heldTeams.length > 0 && (
        <ul className="mb-8 border-l-4 border-amber bg-surface">
          {board.heldTeams.map((team) => (
            <li key={team.workId} className="flex flex-wrap items-center justify-between gap-x-6 border-t border-line px-4 py-2 first:border-0">
              <span>
                <strong>{team.teamName}</strong>{" "}
                {team.emergency
                  ? `Wajib Revisi Darurat di Tahap ${team.stageNumber}, ${team.stageName}.`
                  : `tertahan di Tahap ${team.stageNumber}, ${team.stageName}${team.percent === null ? "" : `. Capaian ${team.percent}%${team.hasScoreOne ? " dengan skor 1" : ""}`}.`}
              </span>
              <Link href={`${base}/evaluasi/${team.workId}`} className="flex min-h-11 items-center font-semibold underline underline-offset-4">
                Buka evaluasi tahap<span className="sr-only"> {team.teamName}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {students.length === 0 ? (
        <Empty
          title="Undang mahasiswa lebih dulu"
          action={
            <Link href={`${base}/pengaturan`} className="button-primary">
              Buka kode dan undangan
            </Link>
          }
        >
          Bagikan kode kelas {classroom.joinCode} atau kirim undangan lewat daftar email.
        </Empty>
      ) : (
        needsPreparation && (
          <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[1fr_22rem]">
            <div>
              <Completion total={students.length} completion={board.completion} units={board.requiredUnits.map((unit) => unit.number)} />
              <Roster key={meeting.id} students={students} />
            </div>
            <ReminderPanel
              key={meeting.id}
              classId={classId}
              className={classroom.name}
              meeting={{ id: meeting.id, number: meeting.number, title: meeting.title, startsAt: meeting.startsAt }}
              waiting={waiting.map(({ name, missing }) => ({ name, missing }))}
              initialMessage="Tinggal sedikit lagi sebelum kelas. Lanjutkan dari bagian terakhir Anda. Bila ada kendala akses, kabari saya."
              lastReminder={
                lastReminder &&
                `Terakhir dikirim ${formatWibShort(lastReminder.at)}: ${lastReminder.sent} dari ${lastReminder.total} terkirim${lastReminder.failed > 0 ? `, ${lastReminder.failed} gagal` : ""}${lastReminder.sent + lastReminder.failed < lastReminder.total ? ", sisanya sedang dikirim" : ""}.`
              }
              blockedReason={
                isArchived
                  ? "Kelas arsip tidak mengirim pengingat."
                  : started
                    ? "Kelas ini sudah dimulai, jadi pengingat tidak dikirim lagi."
                    : isOpen
                      ? null
                      : "Materi pertemuan ini belum dibuka untuk mahasiswa."
              }
              url={new URL("/mahasiswa", getEnv().APP_URL).toString()}
              emailActive={isEmailEnabled(await getSettings()) && !classroom.isDemoSandbox}
            />
          </div>
        )
      )}

      <Section
        title="15 menit pertama"
        note="Soal yang paling sering gagal disarankan lebih dulu. Tambahkan pertanyaan forum yang ingin Anda bahas."
      >
        <OpeningPlanner
          key={meeting.id}
          classId={classId}
          meetingId={meeting.id}
          questions={board.questions}
          forumPosts={board.forumPosts}
          plan={board.plan}
          disabled={isArchived}
        />
      </Section>
      <Section title={`Alur ${meeting.durationMin} menit di kelas`}>
        <AgendaEditor
          key={meeting.id}
          classId={classId}
          meeting={{ id: meeting.id, startsAt: meeting.startsAt, durationMin: meeting.durationMin }}
          agenda={board.agenda}
          disabled={isArchived}
        />
      </Section>
    </>
  );
}

function Completion({
  total,
  completion,
  units,
}: {
  total: number;
  completion: Record<"VIDEO" | "QUIZ" | "READING" | "FORUM", number>;
  units: number[];
}) {
  const rows = [
    ["Video", completion.VIDEO],
    ["Kuis", completion.QUIZ],
    ["Bacaan", completion.READING],
    ["Pertanyaan forum", completion.FORUM],
  ] as const;
  return (
    <div className="mb-8">
      <h2 className="font-bold">Persiapan Unit {units.join(" dan ")}</h2>
      <dl className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {rows.map(([label, count]) => (
          <div key={label} className="grid grid-cols-[1fr_auto] gap-x-3">
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">
              {count} dari {total}
            </dd>
            <span aria-hidden className="col-span-2 mt-1 h-2 overflow-hidden rounded-full bg-line">
              <span className="tumbuh block h-full rounded-full bg-emerald" style={{ width: `${total === 0 ? 0 : (count / total) * 100}%` }} />
            </span>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-ink-soft">Mahasiswa dihitung siap bila keempatnya selesai.</p>
    </div>
  );
}
