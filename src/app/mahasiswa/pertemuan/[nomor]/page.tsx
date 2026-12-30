import type { Metadata } from "next";
import Link from "next/link";
import { shortWhen } from "@/components/mahasiswa/format";
import { MeetingGem } from "@/components/mahasiswa/meeting-gem";
import { Section, Status } from "@/components/mahasiswa/ui";
import { FACET_STYLE } from "@/components/permata/types";
import { formatWib } from "@/lib/reminders";
import { getMeeting } from "@/server/student/home";
import { orNotFound, parseNumber, requireClass } from "../../_lib/context";

type Props = { params: Promise<{ nomor: string }> };
const TONE = { LOCKED: "idle", ACTIVE: "active", COMPLETED: "done", NEEDS_GUIDANCE: "attention" } as const;
const MOMENT = { BEFORE: "Sebelum kelas", DURING: "Saat kelas", AFTER: "Sesudah kelas" } as const;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Pertemuan ${(await params).nomor}` };
}

export default async function MeetingPage({ params }: Props) {
  const number = parseNumber((await params).nomor);
  const { db, user, active } = await requireClass();
  const meeting = await orNotFound(() => getMeeting(db, user, active.id, number));
  const isLocked = meeting.status === "LOCKED";

  return (
    <article className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <header className="grid items-center gap-10 lg:grid-cols-[1.5fr_1fr]">
        <div>
        <p className="text-ink-soft">
          Pertemuan {meeting.number}, tahap {meeting.stage.number} {meeting.stage.name.toLowerCase()}
        </p>
        <h1 className="mt-2 max-w-[24ch] text-4xl leading-tight font-bold tracking-tight text-balance">{meeting.title}</h1>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">
          <Status tone={TONE[meeting.status]}>{FACET_STYLE[meeting.status].label}</Status>
          <span className="text-ink-soft">
            {meeting.startsAt ? `${formatWib(meeting.startsAt)}, ${meeting.durationMin} menit` : "Jadwal belum ditetapkan dosen"}
          </span>
        </div>
        <p className="mt-5 max-w-[60ch] text-lg">Setelah pertemuan ini Anda dapat {meeting.objective.replace(/^Mahasiswa mampu /i, "")}</p>
        {isLocked && (
          <p className="mt-5 border-l-2 border-control pl-4 text-ink-soft">
            {meeting.opensAt
              ? `Materi dibuka ${shortWhen(meeting.opensAt)}. Rencana di bawah sudah dapat Anda baca.`
              : "Dosen belum membagikan materi pertemuan ini."}
          </p>
        )}
        </div>
        <MeetingGem facets={meeting.facets} number={meeting.number} />
      </header>

      <section aria-label="Kegiatan" className="grid gap-8 border-t border-line pt-8 lg:grid-cols-3 lg:gap-0 lg:divide-x lg:divide-line">
        {meeting.activities.map((activity) => (
          <div key={activity.moment} className="lg:px-8 lg:first:pl-0 lg:last:pr-0">
            <h2 className="text-xl font-bold">{MOMENT[activity.moment]}</h2>
            <p className="mt-2">{activity.description}.</p>
            <dl className="mt-4 grid gap-3 text-sm">
              <div>
                <dt className="font-semibold">Alat dan bahan</dt>
                <dd className="text-ink-soft">{activity.tools}</dd>
              </div>
              <div>
                <dt className="font-semibold">Keterampilan yang dilatih</dt>
                <dd className="text-ink-soft">{activity.skills}</dd>
              </div>
              <div>
                <dt className="font-semibold">Fase pembelajaran</dt>
                <dd className="text-ink-soft">{activity.phases.map((phase) => `${phase.number}. ${phase.name}`).join(", ")}</dd>
              </div>
            </dl>
          </div>
        ))}
      </section>

      {meeting.units.length > 0 && (
        <Section title="Unit untuk pertemuan ini" intro={meeting.materialNote}>
          <ul className="divide-y divide-line border-y border-line">
            {meeting.units.map((unit) => (
              <li key={unit.number}>
                <Link href={`/mahasiswa/belajar/${unit.number}`} className="group flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 py-3">
                  <span className="flex-1 basis-64 font-medium group-hover:underline">
                    Unit {unit.number}. {unit.title}
                  </span>
                  <Status tone={unit.isReady ? "done" : unit.isRequired && !isLocked ? "active" : "idle"}>
                    {unit.isReady ? "Siap" : unit.isRequired ? "Wajib sebelum kelas" : "Untuk diulas kembali"}
                  </Status>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={`Alur ${meeting.durationMin} menit di kelas`}>
        {/* Lebar potongan sebanding dengan menitnya. */}
        <div aria-hidden="true" className="mb-6 flex h-3 gap-1 px-1">
          {meeting.agenda.map((item, i) => (
            <span key={i} style={{ flexGrow: item.minutes }} className={`tumbuh basis-0 -skew-x-12 rounded-[2px] ${i % 2 ? "bg-emerald/45" : "bg-emerald"}`} />
          ))}
        </div>
        <ol className="divide-y divide-line border-y border-line">
          {meeting.agenda.map((item) => (
            <li key={item.title} className="grid grid-cols-[4.5rem_1fr] gap-4 py-3">
              <span className="font-semibold tabular-nums">{item.minutes} menit</span>
              <span>
                <span className="block font-semibold">{item.title}</span>
                <span className="text-ink-soft">{item.description}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Luaran">
        <p className="max-w-[60ch] text-lg">{meeting.output}</p>
        {meeting.note && <p className="mt-3 max-w-[60ch] text-ink-soft">{meeting.note}</p>}
      </Section>

      <nav aria-label="Pertemuan lain" className="flex flex-wrap justify-between gap-4 border-t border-line pt-6">
        {meeting.previous && (
          <Link href={`/mahasiswa/pertemuan/${meeting.previous.number}`} className="min-h-11 max-w-80 hover:underline">
            <span className="block text-sm text-ink-soft">Pertemuan {meeting.previous.number}</span>
            <span className="font-semibold">{meeting.previous.title}</span>
          </Link>
        )}
        {meeting.next && (
          <Link href={`/mahasiswa/pertemuan/${meeting.next.number}`} className="ml-auto min-h-11 max-w-80 text-right hover:underline">
            <span className="block text-sm text-ink-soft">Pertemuan {meeting.next.number}</span>
            <span className="font-semibold">{meeting.next.title}</span>
          </Link>
        )}
      </nav>
    </article>
  );
}
