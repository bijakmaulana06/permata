import type { Metadata } from "next";
import Link from "next/link";
import { score2 } from "@/components/mahasiswa/format";
import { ImprovementForm } from "@/components/mahasiswa/improvement-form";
import { SkillChart } from "@/components/mahasiswa/skill-chart";
import { stageStatus } from "@/components/mahasiswa/stage-status";
import { FacetBar, Section, Status, type Tone } from "@/components/mahasiswa/ui";
import { UasForm } from "@/components/mahasiswa/uas-form";
import { SKILL_SLUGS } from "@/server/student/home";
import { getPortfolio, getUas, type SkillView } from "@/server/student/portfolio";
import { getTeamRoom } from "@/server/student/team";
import { requireClass } from "../_lib/context";

export const metadata: Metadata = { title: "Portofolio 4C dan UAS" };

const tone = (stage: SkillView["stages"][number]): Tone =>
  stage.metTarget === null ? "idle" : stage.metTarget ? "done" : "attention";

export default async function PortfolioPage({ searchParams }: { searchParams: Promise<{ keterampilan?: string }> }) {
  const { keterampilan } = await searchParams;
  const { db, user, active } = await requireClass();
  const [portfolio, uas, room] = await Promise.all([
    getPortfolio(db, user, active.id),
    getUas(db, user, active.id),
    getTeamRoom(db, user, active.id),
  ]);
  const skill =
    portfolio.skills.find((item) => SKILL_SLUGS[item.key] === keterampilan) ??
    portfolio.skills.find((item) => portfolio.improvements.some((row) => row.skillKey === item.key && !row.submittedAt)) ??
    portfolio.skills[0];
  if (!skill) return <p className="text-lg">Rubrik 4C belum disiapkan oleh Dosen Koordinator.</p>;

  const latest = skill.stages.findLast((stage) => stage.final !== null);
  const level = latest && skill.levels.find((item) => item.score === Math.min(4, Math.max(1, Math.floor(latest.final!))));
  const nextLevel = level && skill.levels.find((item) => item.score === level.score + 1);
  const scored = portfolio.skills.flatMap((item) => item.stages).filter((stage) => stage.metTarget !== null);
  const open = portfolio.improvements.filter((item) => !item.submittedAt);
  const now = new Date().getTime();

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <header>
        <h1 className="text-4xl font-bold tracking-tight">Portofolio {user.name}</h1>
        <p className="mt-3 text-lg text-ink-soft">
          {scored.length === 0
            ? "Skor 4C muncul setelah dosen dan rekan tim menilai tahap pertama."
            : `${scored.filter((stage) => stage.metTarget).length} dari ${scored.length} target tahap tercapai.`}
        </p>
        <nav aria-label="Keterampilan 4C" className="mt-7">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-1 lg:grid-cols-4">
            {portfolio.skills.map((item) => {
              const last = item.stages.findLast((stage) => stage.final !== null);
              const isActive = item.key === skill.key;
              return (
                <li key={item.key}>
                  <Link
                    href={`/mahasiswa/portofolio?keterampilan=${SKILL_SLUGS[item.key]}`}
                    scroll={false}
                    aria-current={isActive ? "true" : undefined}
                    className={`block border-t-2 py-3 ${isActive ? "border-ink" : "border-line hover:border-control"}`}
                  >
                    <span className={isActive ? "font-bold" : "font-medium"}>{item.name}</span>
                    <span className="my-1 block text-3xl font-bold tracking-tight">{score2(last?.final ?? null)}</span>
                    <FacetBar
                      parts={item.stages.map(tone)}
                      label={`${item.stages.filter((stage) => stage.metTarget).length} dari 4 target tahap tercapai`}
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <section aria-labelledby="keterampilan" className="grid grid-cols-[minmax(0,1fr)] gap-10 border-t border-line pt-8 lg:grid-cols-[minmax(0,1.6fr)_1fr] lg:gap-14">
        <div className="min-w-0">
          <h2 id="keterampilan" className="mb-4 text-2xl font-bold tracking-tight">
            {skill.name}, tahap 1 sampai 4
          </h2>
          <SkillChart key={skill.key} skill={skill} />
        </div>
        <div>
          {latest && level ? (
            <>
              <h3 className="text-lg font-bold">
                Tahap {latest.number}: {level.label.toLowerCase()}
              </h3>
              <p className="mt-1">
                <Status tone={tone(latest)}>
                  {latest.metTarget ? "Mencapai target" : "Di bawah target"}, {stageStatus(latest).toLowerCase()}
                </Status>
              </p>
              <p className="mt-3 text-ink-soft">{level.descriptor}</p>
              {latest.indicators.length > 0 && (
                <>
                  <h4 className="mt-6 font-semibold">Skor dosen untuk lima indikator</h4>
                  <ul className="mt-2 divide-y divide-line border-y border-line">
                    {latest.indicators.map((indicator) => (
                      <li key={indicator.name} className="flex justify-between gap-4 py-2.5">
                        {indicator.name}
                        <span className="font-bold tabular-nums">{indicator.score}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {nextLevel && (
                <p className="mt-5">
                  <span className="font-semibold">Agar naik satu tingkat: </span>
                  {nextLevel.descriptor}
                </p>
              )}
            </>
          ) : (
            <p className="text-ink-soft">Belum ada skor akhir untuk keterampilan ini. Skor muncul setelah dosen dan sedikitnya satu rekan menilai.</p>
          )}
        </div>
      </section>

      <Section
        id="perbaikan"
        title="Tindakan perbaikan"
        intro="Setiap skor di bawah target perlu satu tindakan dan waktu hasilnya terlihat. Dosen memeriksanya pada evaluasi berikutnya."
      >
        {portfolio.improvements.length === 0 ? (
          <p>Tidak ada skor di bawah target. Belum ada tindakan yang perlu ditulis.</p>
        ) : (
          <div className="grid gap-8">
            {open.map((item) => (
              <ImprovementForm key={item.id} item={item} meetings={portfolio.meetings} isReadOnly={active.isArchived} now={now} />
            ))}
            {portfolio.improvements
              .filter((item) => item.submittedAt)
              .map((item) => (
                <ImprovementForm key={`${item.id}-selesai`} item={item} meetings={portfolio.meetings} isReadOnly={active.isArchived} now={now} />
              ))}
          </div>
        )}
      </Section>

      <Section
        id="penilaian"
        title="Penilaian diri dan sejawat"
        intro="Diisi pada akhir tahap. Tim baru dapat mengirim tahapnya setelah semua anggota selesai menilai."
      >
        {room ? (
          <ul className="grid gap-x-8 sm:grid-cols-2 lg:grid-cols-4">
            {room.stages.map((stage) => (
              <li key={stage.number} className="border-t border-line py-4">
                <p className="font-bold">
                  Tahap {stage.number}, {stage.name}
                </p>
                {stage.isOpen ? (
                  <Link href={`/mahasiswa/portofolio/penilaian/${stage.number}`} className="flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4">
                    {stage.status === "PASSED" || stage.status === "SUBMITTED" ? "Lihat penilaian saya" : "Isi penilaian"}
                  </Link>
                ) : (
                  <p className="flex min-h-11 items-center text-ink-soft">Terbuka setelah tahap {stage.number - 1} lulus</p>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p>Penilaian tersedia setelah dosen membagi tim.</p>
        )}
      </Section>

      <Section id="revisi" title="Tabel revisi" intro="Masukan dosen dan guru mitra untuk produk tim, beserta keputusan tim.">
        {portfolio.revisions.length === 0 ? (
          <p>Belum ada masukan. Tabel terisi setelah dosen atau guru mitra memeriksa produk tim.</p>
        ) : (
          <div role="table" aria-label="Tabel revisi" className="border-t border-control">
            <div role="row" className="hidden grid-cols-[9rem_1.2fr_9rem_1.4fr] gap-6 border-b border-control py-2 font-semibold md:grid">
              {["Dari", "Masukan", "Keputusan", "Alasan"].map((name) => (
                <span key={name} role="columnheader">
                  {name}
                </span>
              ))}
            </div>
            {portfolio.revisions.map((entry) => (
              <div key={entry.id} role="row" className="grid gap-x-6 gap-y-1 border-b border-line py-4 md:grid-cols-[9rem_1.2fr_9rem_1.4fr]">
                <span role="cell">
                  <span className="font-semibold">{entry.source}</span>
                  <span className="text-ink-soft md:block"> {entry.stage}</span>
                </span>
                <span role="cell">{entry.feedback}</span>
                <span role="cell" className="font-semibold">
                  {entry.decision ?? "Belum ditanggapi"}
                </span>
                <span role="cell" className="text-ink-soft">
                  {entry.reason ?? "Tim menulis tanggapan di ruang tim."}
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section id="uas" title="Portofolio UAS" intro={uas.isLocked ? undefined : "Lengkapi lima bukti kerja dan satu refleksi, lalu kumpulkan sekali."}>
        <UasForm key={`${uas.classId}-${uas.isLocked}`} uas={uas} isReadOnly={active.isArchived} />
      </Section>
    </div>
  );
}
