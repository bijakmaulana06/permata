import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MaterialEditor } from "@/components/dosen/material-editor";
import { JumpSelect, MeetingForm, ReleasePanel } from "@/components/dosen/meeting-forms";
import { Empty, LinkTabs, PageHead, Section } from "@/components/dosen/ui";
import { getDb } from "@/server/db";
import { getMeetingMaterial } from "@/server/lecturer/material";
import { ISSUE_LABEL } from "@/server/lecturer/material-draft";
import { getLecturer, loadPage } from "../../../_lib/context";

export const metadata: Metadata = { title: "Susun materi" };

export default async function MeetingMaterialPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string; nomor: string }>;
  searchParams: Promise<{ unit?: string }>;
}) {
  const { classId, nomor } = await params;
  const { unit: unitId } = await searchParams;
  const number = Number(nomor);
  if (!Number.isInteger(number) || number < 1 || number > 99) notFound();
  const user = await getLecturer();
  const db = getDb();
  const [data, meetings] = await Promise.all([
    loadPage(() => getMeetingMaterial(db, user, classId, number, unitId)),
    db.meeting.findMany({ where: { classId }, orderBy: { number: "asc" }, select: { number: true, shortTitle: true } }),
  ]);
  const { meeting, unit, links } = data;
  const isArchived = data.classroom.archivedAt !== null;
  const base = `/dosen/${classId}/materi`;

  return (
    <>
      <PageHead
        title={`Susun materi pertemuan ${meeting.number}`}
        tools={
          <JumpSelect
            label="Pertemuan"
            value={`${base}/${meeting.number}`}
            options={meetings.map((row) => ({ href: `${base}/${row.number}`, label: `${row.number}. ${row.shortTitle}` }))}
          />
        }
      >
        {meeting.title}
        {unit && unit.sharedWith.length > 1 && `. Unit ${unit.number} juga dipakai pada pertemuan ${unit.sharedWith.filter((n) => n !== number).join(", ")}.`}
      </PageHead>

      {links.length > 1 && (
        <div className="mb-6">
          <LinkTabs
            label="Unit pertemuan ini"
            items={links.map((link) => ({
              href: `${base}/${meeting.number}?unit=${link.id}`,
              label: `Unit ${link.number}`,
              note: link.isRequired ? undefined : "ulasan",
              active: link.id === unit?.id,
            }))}
          />
        </div>
      )}
      {unit ? (
        <MaterialEditor key={unit.id} classId={classId} unit={unit} disabled={isArchived} />
      ) : (
        <Empty title="Belum ada unit di pertemuan ini">Tautkan unit pada bagian Data pertemuan di bawah untuk mulai menyusun materinya.</Empty>
      )}
      <Section title="Jadwal rilis" note="Materi yang belum lengkap tidak dapat dibagikan. Simpan materi dulu bila Anda baru mengubahnya.">
        <ReleasePanel
          key={meeting.id}
          classId={classId}
          meeting={{ id: meeting.id, number: meeting.number, opensAt: meeting.opensAt, startsAt: meeting.startsAt }}
          issues={data.releaseIssues.flatMap((row) => row.issues.map((issue) => `Unit ${row.unitNumber}: ${ISSUE_LABEL[issue].toLowerCase()}`))}
          now={new Date()}
          disabled={isArchived}
        />
      </Section>
      <Section title="Data pertemuan">
        <MeetingForm
          key={meeting.id}
          classId={classId}
          meeting={{
            id: meeting.id,
            title: meeting.title,
            shortTitle: meeting.shortTitle,
            objective: meeting.objective,
            output: meeting.output,
            note: meeting.note,
          }}
          units={data.allUnits.map((row) => {
            const link = links.find((item) => item.id === row.id);
            return { ...row, use: link ? (link.isRequired ? "REQUIRED" : "REVIEW") : "" };
          })}
          disabled={isArchived}
        />
      </Section>
    </>
  );
}
