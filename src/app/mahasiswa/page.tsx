import Link from "next/link";
import { ClassSwitcher, JoinForm, NameForm, ReminderForm } from "@/components/mahasiswa/class-forms";
import { shortWhen } from "@/components/mahasiswa/format";
import { GemPanel } from "@/components/mahasiswa/gem-panel";
import { Section, Status } from "@/components/mahasiswa/ui";
import { FACET_STYLE, type FacetStatus } from "@/components/permata/types";
import { getHome } from "@/server/student/home";
import { getStudentContext } from "./_lib/context";

const FACET_TONE = { LOCKED: "idle", ACTIVE: "active", COMPLETED: "done", NEEDS_GUIDANCE: "attention" } as const satisfies Record<FacetStatus, string>;

export default async function StudentHome() {
  const { db, user, classes, active } = await getStudentContext();

  if (!user.name) {
    return (
      <div className="max-w-xl py-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Siapa nama Anda?</h1>
        <p className="mt-3 mb-8 text-ink-soft">Dosen dan rekan tim mengenali pekerjaan Anda dari nama ini.</p>
        <NameForm />
      </div>
    );
  }
  if (!active) {
    return (
      <div className="max-w-xl py-6">
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Masukkan kode kelas</h1>
        <p className="mt-3 mb-8 text-ink-soft">
          Kode diberikan dosen Anda. Bila dosen mengundang {user.email}, kelas akan muncul di sini tanpa kode.
        </p>
        <JoinForm />
      </div>
    );
  }

  const home = await getHome(db, user, active.id);
  const [next, ...rest] = home.tasks;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-14">
      <div className="grid grid-cols-[minmax(0,1fr)] items-center gap-10 lg:grid-cols-[1.1fr_1fr]">
        <section aria-labelledby="tugas-berikutnya">
          <p className="text-ink-soft">
            {active.courseName}, {active.name}
          </p>
          {classes.length > 1 && (
            <div className="mt-3">
              <ClassSwitcher classes={classes} activeId={active.id} />
            </div>
          )}
          <p id="tugas-berikutnya" className="mt-6 font-semibold">
            Tugas berikutnya
          </p>
          {next ? (
            <>
              <h1 className="mt-2 text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">{next.title}</h1>
              <p className="mt-4 max-w-[48ch] text-lg text-ink-soft">{next.detail}</p>
              {next.isUrgent && (
                <p className="mt-3">
                  <Status tone="attention">Wajib Revisi Darurat</Status>
                </p>
              )}
              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
                <Link href={next.href} className="button-primary min-h-14 px-7 text-lg">
                  {next.action}
                </Link>
                {next.dueAt && <span className="text-ink-soft">Sebelum {shortWhen(next.dueAt)}</span>}
              </div>
            </>
          ) : (
            <>
              <h1 className="mt-2 text-4xl leading-[1.1] font-bold tracking-tight text-balance sm:text-5xl">
                {active.isArchived ? "Kelas ini sudah diarsipkan" : "Semua tugas saat ini selesai"}
              </h1>
              <p className="mt-4 text-lg text-ink-soft">
                {active.isArchived
                  ? "Materi dan hasil belajar Anda tetap dapat dibaca."
                  : home.upcoming?.startsAt
                    ? `Pertemuan ${home.upcoming.number} berlangsung ${shortWhen(home.upcoming.startsAt)}.`
                    : "Materi berikutnya muncul setelah dosen membagikannya."}
              </p>
              <Link href="/mahasiswa/belajar" className="button-secondary mt-7">
                Buka daftar unit
              </Link>
            </>
          )}
        </section>
        <GemPanel facets={home.facets} selected={home.upcoming?.number ?? null} classId={active.id} />
      </div>

      {rest.length > 0 && (
        <Section title="Setelah itu">
          <ul className="divide-y divide-line border-y border-line">
            {rest.map((task) => (
              <li key={task.key}>
                <Link href={task.href} className="group flex flex-col gap-x-6 gap-y-1 py-4 sm:flex-row sm:items-center">
                  <span className="flex-1">
                    <span className="block font-semibold group-hover:underline">{task.title}</span>
                    <span className="text-ink-soft">{task.detail}</span>
                  </span>
                  <span className="text-sm text-ink-soft">{task.dueAt ? `Sebelum ${shortWhen(task.dueAt)}` : "Tanpa tenggat"}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Pertemuan 1 sampai 16" intro="Setiap tahap ditutup dengan satu luaran. Tim melanjutkan setelah luaran itu disetujui.">
        <div className="grid gap-x-10 gap-y-8 md:grid-cols-2 xl:grid-cols-4">
          {home.stages.map((stage) => (
            <div key={stage.number}>
              <h3 className="font-bold">
                {stage.number}. {stage.name}
              </h3>
              <p className="text-sm text-ink-soft">Luaran: {stage.deliverable}</p>
              <ol className="mt-3 divide-y divide-line border-t border-line">
                {stage.meetings.map((meeting) => (
                  <li key={meeting.number}>
                    <Link
                      href={`/mahasiswa/pertemuan/${meeting.number}`}
                      className="group flex min-h-14 gap-3 py-2.5"
                      aria-current={meeting.number === home.upcoming?.number ? "date" : undefined}
                    >
                      <span className="w-6 shrink-0 font-bold tabular-nums">{meeting.number}</span>
                      <span>
                        <span className="block font-medium group-hover:underline">{meeting.shortTitle}</span>
                        <Status tone={FACET_TONE[meeting.status]}>{FACET_STYLE[meeting.status].label}</Status>
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </Section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 border-t border-line pt-8 lg:grid-cols-2">
        <section aria-labelledby="pengingat">
          <h2 id="pengingat" className="text-2xl font-bold tracking-tight">
            Kapan Anda ingin diingatkan?
          </h2>
          <p className="mt-2 mb-5 max-w-[60ch] text-ink-soft">
            Pengingat dikirim lewat email dan notifikasi di sini, hanya bila persiapan kelas belum selesai.
          </p>
          <ReminderForm key={active.id} classId={active.id} initial={active.reminderChoice} isReadOnly={active.isArchived} />
        </section>
        <details className="self-start">
          <summary className="min-h-11 cursor-pointer text-lg font-semibold">Ikut kelas lain</summary>
          <p className="mt-2 mb-5 text-ink-soft">Kelas yang sudah Anda ikuti tidak berubah.</p>
          <JoinForm isSecondary />
        </details>
      </div>
    </div>
  );
}
