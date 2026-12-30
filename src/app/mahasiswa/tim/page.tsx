import type { Metadata } from "next";
import Link from "next/link";
import { fileSize, shortWhen } from "@/components/mahasiswa/format";
import { AiNotes, SharedFieldEditor } from "@/components/mahasiswa/shared-editors";
import { ReviewForm, RevisionReply, SubmitStage, TaskList } from "@/components/mahasiswa/team-forms";
import { Section, Status, type Tone } from "@/components/mahasiswa/ui";
import { UploadPanel } from "@/components/mahasiswa/upload-panel";
import { formatWib } from "@/lib/reminders";
import type { WorkStatus } from "@/lib/pedagogy-rules";
import { isStorageEnabled } from "@/server/publik/story-form";
import { getSettings } from "@/server/settings";
import { getTeamRoom, type TeamRoom, type WorkView } from "@/server/student/team";
import { requireClass } from "../_lib/context";

export const metadata: Metadata = { title: "Tim" };

const STATUS: Record<WorkStatus, { tone: Tone; label: string }> = {
  DRAFT: { tone: "active", label: "Draf berjalan" },
  SUBMITTED: { tone: "done", label: "Terkirim, hanya baca" },
  REVISION_REQUESTED: { tone: "attention", label: "Perbaikan diminta" },
  EMERGENCY_REVISION: { tone: "attention", label: "Wajib Revisi Darurat" },
  PASSED: { tone: "done", label: "Lulus" },
};

export default async function TeamPage({ searchParams }: { searchParams: Promise<{ tahap?: string }> }) {
  const { tahap } = await searchParams;
  const { db, user, active } = await requireClass();
  const room = await getTeamRoom(db, user, active.id, Number(tahap) || undefined);

  if (!room) {
    return (
      <div className="max-w-xl py-6">
        <h1 className="text-4xl font-bold tracking-tight">Anda belum masuk tim</h1>
        <p className="mt-3 text-ink-soft">
          Dosen membagi tim untuk {active.name}. Ruang kerja, tugas, dan telaah akan muncul di sini setelah pembagian selesai.
        </p>
        <Link href="/mahasiswa/belajar" className="button-secondary mt-6">
          Lanjutkan belajar
        </Link>
      </div>
    );
  }
  const { team, stage, work, review } = room;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <header>
        <p className="text-ink-soft">
          {team.name}
          {team.targetGrade && `, untuk ${team.targetGrade.replace(/^Kelas/, "kelas")}`}
          {team.partnerSchool && ` di ${team.partnerSchool}`}
        </p>
        <h1 className="mt-2 text-4xl leading-tight font-bold tracking-tight text-balance">{team.productTitle ?? `Produk ${team.name}`}</h1>
        {team.productBrief && <p className="mt-3 max-w-[60ch] text-lg text-ink-soft">{team.productBrief}</p>}
        <p className="mt-4 text-ink-soft">
          Anggota: {team.members.map((member) => `${member.name}${member.isLeader ? " (ketua)" : ""}`).join(", ")}
        </p>
        <nav aria-label="Tahap" className="mt-8">
          <ol className="grid grid-cols-2 gap-x-3 gap-y-2 lg:grid-cols-4">
            {room.stages.map((item) => {
              const status = item.status ? STATUS[item.status] : null;
              return (
                <li key={item.number}>
                  <Link
                    href={`/mahasiswa/tim?tahap=${item.number}`}
                    scroll={false}
                    aria-current={item.number === stage.number ? "step" : undefined}
                    className={`block border-t-2 py-3 ${item.number === stage.number ? "border-ink" : "border-line hover:border-control"}`}
                  >
                    <span className={`block ${item.number === stage.number ? "font-bold" : "font-medium"}`}>
                      {item.number}. {item.name}
                    </span>
                    <Status tone={status?.tone ?? "idle"}>{status?.label ?? "Belum terbuka"}</Status>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      </header>

      {work ? (
        <Workroom room={room} work={work} isArchived={active.isArchived} isDemo={user.isDemoSandbox} />
      ) : (
        <div className="max-w-xl border-t border-line pt-8">
          <h2 className="text-2xl font-bold tracking-tight">Tahap {stage.number} belum terbuka</h2>
          <p className="mt-3 text-ink-soft">
            Tahap ini terbuka setelah dosen meluluskan tahap {stage.number - 1}. Luarannya nanti: {stage.deliverable.toLowerCase()}.
          </p>
        </div>
      )}

      <Section
        id="telaah"
        title="Telaah antar-tim"
        intro="Setiap tim menelaah satu tim lain. Pujian dan saran wajib diisi, dan harus cukup spesifik untuk ditindaklanjuti."
      >
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
          <div>
            <h3 className="text-xl font-bold">{review.giving ? `Telaah untuk ${review.giving.teamName}` : "Telaah untuk tim lain"}</h3>
            {review.giving ? (
              <div className="mt-3">
                <p className="font-semibold">{review.giving.productTitle ?? "Judul produk belum ditulis"}</p>
                <p className="text-ink-soft">
                  {[review.giving.targetGrade, review.giving.productBrief].filter(Boolean).join(". ")}
                </p>
                {review.giving.reasons?.some(Boolean) ? (
                  <dl className="mt-4 grid gap-3">
                    {["Isi", "Pedagogi", "Teknologi"].map((name, i) => (
                      <div key={name}>
                        <dt className="text-sm font-semibold">{name}</dt>
                        <dd>{review.giving!.reasons![i] || "Belum ditulis"}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-3 text-ink-soft">Tim ini belum menulis alasan keputusannya. Telaah judul dan kebutuhan siswanya.</p>
                )}
                <h4 className="mt-5 font-semibold">Berkas produk</h4>
                {review.giving.files.length > 0 ? (
                  <ul className="mt-1 divide-y divide-line border-y border-line">
                    {review.giving.files.map((file) => (
                      <li key={file.id} className="flex items-center gap-x-6 py-2">
                        <span className="min-w-0 flex-1 break-words">
                          {file.fileName} <span className="text-sm whitespace-nowrap text-ink-soft">({fileSize(file.sizeBytes)})</span>
                        </span>
                        <a
                          href={`/api/uploads/${file.id}/download`}
                          aria-label={`Unduh ${file.fileName}`}
                          className="flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4"
                        >
                          Unduh
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-ink-soft">Tim ini belum mengunggah berkas untuk tahap ini.</p>
                )}
                {review.giving.externalUrl && /^https?:\/\//i.test(review.giving.externalUrl) && (
                  <a href={review.giving.externalUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4">
                    Buka tautan produk
                  </a>
                )}
                <div className="mt-6">
                  <ReviewForm key={review.giving.pairId} giving={review.giving} isReadOnly={active.isArchived} />
                </div>
              </div>
            ) : (
              <p className="mt-2 text-ink-soft">Dosen belum memasangkan tim untuk tahap ini.</p>
            )}
          </div>
          <div>
            <h3 className="text-xl font-bold">Telaah untuk tim Anda</h3>
            {review.received.length === 0 ? (
              <p className="mt-2 text-ink-soft">Belum ada telaah yang masuk.</p>
            ) : (
              <ul className="mt-2 divide-y divide-line">
                {review.received.map((item, i) => (
                  <li key={i} className="py-4">
                    <p className="text-sm text-ink-soft">Rekan Kelas</p>
                    <p className="mt-1">
                      <span className="font-semibold">Pujian: </span>
                      {item.praise}
                    </p>
                    <p className="mt-1">
                      <span className="font-semibold">Saran: </span>
                      {item.suggestion}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Section>
    </div>
  );
}

function Banner({ work, stage }: { work: WorkView; stage: TeamRoom["stage"] }) {
  const sent = work.submittedAt && `Dikirim ${formatWib(work.submittedAt)}${work.submittedBy ? ` oleh ${work.submittedBy}` : ""}.`;
  if (work.status === "DRAFT") return null;
  if (work.status === "EMERGENCY_REVISION" || work.hazardNote) {
    return (
      <div role="alert" className="rounded-lg border-2 border-amber bg-surface p-5 sm:p-6">
        <h2 className="text-2xl font-bold tracking-tight">Wajib Revisi Darurat</h2>
        <p className="mt-2 max-w-[64ch]">
          Guru mitra menemukan kesalahan materi yang membahayakan siswa. Produk tidak boleh dipakai di kelas sampai diperbaiki dan diperiksa
          dosen, berapa pun skornya.
        </p>
        {work.hazardNote && (
          <p className="mt-3 max-w-[64ch]">
            <span className="font-semibold">Catatan guru mitra: </span>
            {work.hazardNote}
          </p>
        )}
        <p className="mt-3 text-ink-soft">
          {work.isEditable ? "Ruang kerja terbuka. Perbaiki materinya, lalu kirim ulang tahap ini." : `${sent ?? ""} Menunggu dosen memeriksa perbaikan.`}
        </p>
      </div>
    );
  }
  const text = {
    REVISION_REQUESTED: {
      title: "Dosen meminta perbaikan",
      body: "Ruang kerja terbuka kembali. Baca catatan di bawah, perbaiki, lalu kirim ulang tahap ini.",
    },
    SUBMITTED: { title: "Menunggu evaluasi dosen", body: `${sent ?? ""} Isinya hanya dapat dibaca.` },
    PASSED: { title: `Tahap ${stage.number} lulus`, body: `${sent ?? ""} Isinya hanya dapat dibaca.` },
  }[work.status];
  return (
    <div role="status" className={`border-l-2 pl-5 ${work.status === "REVISION_REQUESTED" ? "border-amber" : "border-emerald"}`}>
      <h2 className="text-xl font-bold">{text.title}</h2>
      <p className="mt-1 text-ink-soft">{text.body}</p>
      {work.evaluation?.note && (
        <p className="mt-3 max-w-[64ch]">
          <span className="font-semibold">Catatan dosen: </span>
          {work.evaluation.note}
        </p>
      )}
    </div>
  );
}

async function Workroom({ room, work, isArchived, isDemo }: { room: TeamRoom; work: WorkView; isArchived: boolean; isDemo: boolean }) {
  const { stage, team } = room;
  const isEditable = work.isEditable && !isArchived;
  const shown = { ...work, isEditable };
  const doneTasks = work.tasks.filter((task) => task.isDone).length;
  return (
    <>
      <Banner work={work} stage={stage} />

      <Section
        id="tugas"
        title={`Tugas menuju ${stage.deliverable.toLowerCase()}`}
        intro={
          work.tasks.length > 0
            ? `${doneTasks} dari ${work.tasks.length} tugas selesai.${stage.dueAt && isEditable ? ` Tenggat penilaian ${shortWhen(stage.dueAt)}.` : ""}`
            : isEditable
              ? "Bagi pekerjaan tahap ini menjadi tugas kecil, satu penanggung jawab untuk setiap tugas."
              : "Tim tidak mencatat tugas pada tahap ini."
        }
      >
        {(isEditable || work.tasks.length > 0) && <TaskList key={stage.id} work={shown} members={team.members} />}
      </Section>

      <Section
        id="alasan"
        title="Alasan di balik keputusan tim"
        intro={isEditable ? "Semua anggota dapat menyunting. Bila rekan mengubah isian yang sama, Anda memilih versi yang dipakai." : undefined}
      >
        <div className="grid gap-8 lg:grid-cols-3">
          {(
            [
              ["tpackContent", "Isi", "Apa yang sulit bagi siswa, dan apa buktinya?"],
              ["tpackPedagogy", "Pedagogi", "Teori apa yang mendasari kegiatannya?"],
              ["tpackTechnology", "Teknologi", "Apa yang sulit dilakukan siswa tanpa teknologi ini?"],
            ] as const
          ).map(([field, label, hint]) => (
            <SharedFieldEditor
              key={`${work.id}-${field}`}
              workId={work.id}
              field={field}
              label={label}
              hint={hint}
              value={work.fields[field]}
              isEditable={isEditable}
            />
          ))}
        </div>
      </Section>

      <Section id="catatan-ai" title="Catatan penggunaan AI" intro={isEditable ? "Sebutkan alatnya, bagian yang dibantu, dan cara tim memeriksa hasilnya." : undefined}>
        <AiNotes key={work.id} workId={work.id} notes={work.aiNotes} isEditable={isEditable} />
      </Section>

      <Section id="berkas" title="Berkas draf dan produk">
        <UploadPanel key={work.id} work={shown} isStorageReady={isStorageEnabled(await getSettings())} isDemo={isDemo} />
        <div className="mt-8 max-w-3xl">
          <SharedFieldEditor
            key={work.id}
            workId={work.id}
            field="externalUrl"
            label="Tautan luar"
            hint="Pelengkap berkas, misalnya folder Drive, Canva, atau YouTube."
            value={work.fields.externalUrl}
            isEditable={isEditable}
            isUrl
          />
        </div>
      </Section>

      {work.revisions.length > 0 && (
        <Section id="revisi" title="Masukan dan tanggapan tim">
          <ul className="divide-y divide-line border-y border-line">
            {work.revisions.map((entry) => (
              <li key={entry.id} className="grid gap-x-10 gap-y-2 py-4 md:grid-cols-2">
                <p>
                  <span className="font-semibold">{entry.source}: </span>
                  {entry.feedback}
                </p>
                {isArchived ? <p>{entry.decision ?? "Belum ditanggapi"}</p> : <RevisionReply entry={entry} isEditable={isEditable} />}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section
        id="ketercapaian"
        title={`Ketercapaian tahap ${stage.number}`}
        intro="Tim melanjutkan bila capaiannya sedikitnya 70% dan tidak ada skor 1."
      >
        {work.evaluation ? (
          <p className="mb-5 flex flex-wrap items-baseline gap-x-4">
            <span className="text-4xl font-bold tracking-tight">{work.evaluation.percent}%</span>
            <Status tone={work.evaluation.passed ? "done" : "attention"}>
              {work.evaluation.label ?? (work.evaluation.passed ? "Tercapai" : "Belum tercapai")}
              {work.evaluation.hasScoreOne && ", masih ada skor 1"}
            </Status>
            <span className="text-ink-soft">Dinilai {shortWhen(work.evaluation.decidedAt)}</span>
          </p>
        ) : (
          <p className="mb-5 text-ink-soft">Dosen belum menilai tahap ini. Lima indikator berikut akan dipakai.</p>
        )}
        <ul className="divide-y divide-line border-y border-line">
          {work.indicators.map((indicator) => (
            <li key={indicator.id} className="grid grid-cols-[1fr_auto] gap-x-6 py-4">
              <span>
                <span className="font-semibold">{indicator.name}</span>
                <span className="mt-0.5 block max-w-[72ch] text-ink-soft">{indicator.criterion}</span>
                <span className="mt-0.5 block text-sm text-ink-soft">Bukti: {indicator.evidence}</span>
              </span>
              <span className={`text-2xl font-bold tabular-nums ${indicator.score === 1 ? "text-amber" : ""}`}>
                {indicator.score ?? <span className="text-base font-medium text-ink-soft">Belum dinilai</span>}
              </span>
            </li>
          ))}
        </ul>
        {work.validation && (
          <p className="mt-5">
            <span className="font-semibold">Validasi guru mitra: </span>
            {String(work.validation.percent).replace(".", ",")}%, {work.validation.label}
          </p>
        )}
      </Section>

      {isEditable && (
        <Section id="kirim" title={`Kirim tahap ${stage.number}`} intro={stage.requirement}>
          <div className="max-w-3xl">
            <SubmitStage work={work} stageNumber={stage.number} />
            <Link href={`/mahasiswa/portofolio/penilaian/${stage.number}`} className="mt-3 inline-flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4">
              Isi penilaian diri dan sejawat
            </Link>
          </div>
        </Section>
      )}

      <details className="border-t border-line pt-6">
        <summary className="flex min-h-11 cursor-pointer items-center text-lg font-semibold underline underline-offset-4">Riwayat perubahan ({work.edits.length})</summary>
        {work.edits.length === 0 ? (
          <p className="mt-2 text-ink-soft">Belum ada perubahan yang tercatat.</p>
        ) : (
          <ol className="mt-2 divide-y divide-line border-y border-line">
            {work.edits.map((edit) => (
              <li key={edit.id} className="py-3">
                <p>
                  <span className="font-semibold">{edit.by}</span>, {edit.field.toLowerCase()}
                  <span className="text-ink-soft">, {shortWhen(edit.at)}</span>
                </p>
                {edit.before && <p className="mt-1 line-clamp-3 max-w-[72ch] text-sm text-ink-soft line-through">{edit.before}</p>}
                {edit.after && <p className="mt-1 line-clamp-3 max-w-[72ch] text-sm">{edit.after}</p>}
              </li>
            ))}
          </ol>
        )}
      </details>
    </>
  );
}
