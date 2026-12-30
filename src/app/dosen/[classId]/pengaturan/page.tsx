import type { Metadata } from "next";
import {
  ArchivePanel,
  ClassDetailsForm,
  DeadlineForm,
  InviteStudents,
  JoinCodePanel,
  ScheduleForm,
} from "@/components/dosen/class-forms";
import { PageHead, Section } from "@/components/dosen/ui";
import { getDb } from "@/server/db";
import { isEmailEnabled } from "@/server/env";
import { getSettings } from "@/server/settings";
import { getClassSettings } from "@/server/lecturer/classes";
import { toWibInput } from "@/server/lecturer/format";
import { getLecturer, loadPage } from "../../_lib/context";

export const metadata: Metadata = { title: "Pengaturan kelas" };

export default async function SettingsPage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const user = await getLecturer();
  const data = await loadPage(() => getClassSettings(getDb(), user, classId));
  const { classroom } = data;
  return (
    <>
      <PageHead title="Pengaturan kelas">
        {classroom.name}, {classroom.courseName}. {data.studentCount} mahasiswa bergabung. Diampu {data.lecturers.join(", ")}.
      </PageHead>
      {/* Kelas arsip hanya dapat dibaca; server menolak perubahannya juga. */}
      <fieldset disabled={classroom.archivedAt !== null} className="min-w-0 disabled:opacity-60">
        <legend className="sr-only">Pengaturan yang dapat diubah</legend>
        <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[20rem_1fr]">
          <div>
            <h2 className="mb-3 text-xl font-bold tracking-tight">Kode kelas</h2>
            <JoinCodePanel classId={classId} code={classroom.joinCode} locked={classroom.isDemoSandbox} />
          </div>
          <div>
            <h2 className="mb-3 text-xl font-bold tracking-tight">Undang mahasiswa</h2>
            <InviteStudents
              classId={classId}
              canMail={isEmailEnabled(await getSettings()) && !classroom.isDemoSandbox}
              invites={data.invites.map(({ id, email, acceptedAt }) => ({ id, email, accepted: acceptedAt !== null }))}
            />
          </div>
        </div>
        <Section title="Tanggal pertemuan" note="Semua waktu memakai WIB.">
          <ScheduleForm
            classId={classId}
            meetings={data.meetings.map(({ id, number, shortTitle, startsAt }) => ({
              id,
              number,
              title: shortTitle,
              startsAt: toWibInput(startsAt),
            }))}
          />
        </Section>
        <Section
          title="Tenggat penilaian"
          note="Setelah tenggat lewat, Anda dapat menetapkan skor 4C walau penilaian sejawat belum lengkap."
        >
          <DeadlineForm
            classId={classId}
            stages={data.stages.map(({ id, number, name, assessmentDueAt }) => ({
              id,
              number,
              name,
              dueAt: toWibInput(assessmentDueAt),
            }))}
          />
        </Section>
        <Section title="Data kelas">
          <ClassDetailsForm
            classId={classId}
            defaults={{ name: classroom.name, courseName: classroom.courseName, semester: classroom.semester }}
          />
        </Section>
      </fieldset>
      <Section title="Arsip">
        <ArchivePanel classId={classId} archived={classroom.archivedAt !== null} />
      </Section>
    </>
  );
}
