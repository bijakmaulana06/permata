"use client";

import Link from "next/link";
import { useState } from "react";
import { finalizeScores, requestImprovement, saveScores } from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import { INDICATORS_PER_SKILL, LECTURER_WEIGHT, PEER_WEIGHT } from "@/lib/pedagogy-rules";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import type { ScoreSheet, SkillBoard } from "@/server/lecturer/skills";
import { ActionButton, ConfirmDialog, ScoreRow, useServerAction, useUnsavedWarning } from "./client";
import { RESULT_STATUS } from "./labels";
import { Status, TableWrap, TD, TH } from "./ui";

type Student = SkillBoard["students"][number];
type SkillCell = Student["skills"][number];

const FILTERS = {
  all: { label: "Semua", test: () => true },
  unscored: { label: "Belum dinilai Dosen", test: (cell: SkillCell) => cell.status === "WAITING_LECTURER" },
  peer: {
    label: "Sejawat belum lengkap",
    test: (cell: SkillCell) => cell.status === "WAITING_PEER" || cell.status === "PROVISIONAL",
  },
  support: { label: "Perlu Didampingi", test: (cell: SkillCell) => cell.metTarget === false },
} as const;
type Filter = keyof typeof FILTERS;

export function SkillRoster({
  base,
  students,
  skills,
}: {
  base: string;
  students: readonly Student[];
  skills: readonly { key: string; name: string }[];
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const matches = (student: Student, key: Filter) => student.skills.some(FILTERS[key].test);
  const needle = query.trim().toLocaleLowerCase("id");
  const rows = students.filter(
    (student) =>
      matches(student, filter) &&
      `${student.name} ${student.studentNumber ?? ""} ${student.team?.name ?? ""}`.toLocaleLowerCase("id").includes(needle),
  );
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <div role="group" aria-label="Saring mahasiswa" className="flex flex-wrap gap-2">
          {(Object.keys(FILTERS) as Filter[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className="min-h-11 rounded-lg border border-control bg-surface px-4 text-sm font-semibold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
            >
              {FILTERS[key].label}{" "}
              <span className="tabular-nums">{students.filter((student) => matches(student, key)).length}</span>
            </button>
          ))}
        </div>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Cari nama, NIM, atau tim"
          placeholder="Cari nama atau tim"
          className="field min-h-11 px-3 sm:ml-auto sm:w-56"
        />
      </div>
      {rows.length === 0 ? (
        <p className="border-y border-line py-6 text-ink-soft">Tidak ada mahasiswa yang cocok.</p>
      ) : (
        <TableWrap label="Skor 4C setiap mahasiswa">
          <table className="w-full min-w-3xl">
            <thead>
              <tr>
                <th scope="col" className={`${TH} sticky left-0 bg-surface`}>
                  Nama
                </th>
                <th scope="col" className={TH}>
                  Tim
                </th>
                {skills.map((skill) => (
                  <th key={skill.key} scope="col" className={TH}>
                    {skill.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((student) => (
                <tr key={student.id}>
                  <th scope="row" className={`${TD} sticky left-0 bg-surface text-left`}>
                    <Link
                      href={`${base}&mahasiswa=${student.id}`}
                      className="-my-2 flex min-h-11 items-center font-semibold underline decoration-control underline-offset-4 hover:decoration-ink"
                    >
                      {student.name}
                    </Link>
                  </th>
                  <td className={`${TD} whitespace-nowrap text-ink-soft`}>{student.team?.name ?? "Belum ada"}</td>
                  {student.skills.map((cell) => (
                    <td key={cell.key} className={`${TD} whitespace-nowrap`}>
                      {cell.finalScore === null ? (
                        <span className="text-sm text-ink-soft">{RESULT_STATUS[cell.status]}</span>
                      ) : (
                        <>
                          <strong className="tabular-nums">{formatNumber(cell.finalScore, 2)}</strong>{" "}
                          <span className={`text-sm ${cell.metTarget ? "text-ink-soft" : "font-semibold text-amber"}`}>
                            {cell.metTarget ? RESULT_STATUS[cell.status].toLowerCase() : "di bawah target"}
                          </span>
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
    </div>
  );
}

export function BulkFinalize({ classId, stageId, count }: { classId: string; stageId: string; count: number }) {
  const [asking, setAsking] = useState(false);
  const { state, pending, run } = useServerAction();
  return (
    <div>
      {count > 0 && (
        <button type="button" className="button-secondary" onClick={() => setAsking(true)}>
          Tetapkan {count} skor akhir
        </button>
      )}
      <FormNote state={state} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Tetapkan ${count} skor akhir?`}
        confirmLabel="Tetapkan Skor Akhir"
        pending={pending}
        onConfirm={() =>
          run(() => finalizeScores(classId, { stageId, studentId: null, skillKey: null }), () => setAsking(false))
        }
      >
        <p>
          Tenggat sudah lewat dan penilaian sejawat belum lengkap. Skor dihitung dari sejawat yang sudah menilai, atau dari skor
          Dosen saja bila belum ada satu pun.
        </p>
        <p>Nama Anda dan waktunya dicatat.</p>
      </ConfirmDialog>
    </div>
  );
}

export function SupportList({
  classId,
  base,
  stageId,
  students,
  skills,
  disabled,
}: {
  classId: string;
  base: string;
  stageId: string;
  students: readonly Student[];
  skills: readonly { key: string; name: string }[];
  disabled: boolean;
}) {
  const rows = students.flatMap((student) =>
    student.skills.flatMap((cell, i) => (cell.metTarget === false ? [{ student, cell, skill: skills[i].name }] : [])),
  );
  if (rows.length === 0) {
    return (
      <p className="border-y border-line py-6 text-ink-soft">
        Tidak ada mahasiswa dengan skor akhir di bawah target tahap ini.
      </p>
    );
  }
  return (
    <ul className="border-y border-line">
      {rows.map(({ student, cell, skill }) => (
        <li
          key={`${student.id}-${cell.key}`}
          className="grid gap-x-8 gap-y-2 border-t border-line py-3 first:border-0 md:grid-cols-[16rem_1fr]"
        >
          <div>
            <Link
              href={`${base}&mahasiswa=${student.id}`}
              className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              {student.name}
            </Link>
            <p className="text-sm text-ink-soft">
              {skill} <strong className="text-ink tabular-nums">{formatNumber(cell.finalScore ?? 0, 2)}</strong>,{" "}
              {student.team?.name ?? "tanpa tim"}
            </p>
          </div>
          <Improvement classId={classId} stageId={stageId} studentId={student.id} cell={cell} disabled={disabled} />
        </li>
      ))}
    </ul>
  );
}

function Improvement({
  classId,
  stageId,
  studentId,
  cell,
  disabled,
}: {
  classId: string;
  stageId: string;
  studentId: string;
  cell: SkillCell;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const { state, pending, run } = useServerAction();
  const { action } = cell;
  return (
    <div>
      {action?.requestNote && (
        <p>
          <span className="font-semibold">Permintaan Anda:</span> {action.requestNote}
        </p>
      )}
      {action?.submittedAt ? (
        <div className="mt-1">
          <Status tone="done">Rencana dikirim {formatWibShort(action.submittedAt)}</Status>
          <p>{action.action}</p>
          <p className="text-ink-soft">Terlihat pada: {action.visibleAt}</p>
        </div>
      ) : (
        action && <Status tone="active">Menunggu rencana mahasiswa</Status>
      )}
      {!disabled &&
        (open ? (
          <form
            className="mt-1"
            onSubmit={(event) => {
              event.preventDefault();
              run(
                () => requestImprovement(classId, { stageId, studentId, skillKey: cell.key, note }),
                () => {
                  setOpen(false);
                  setNote("");
                },
              );
            }}
          >
            <label className="block text-sm font-semibold">
              Apa yang perlu diperbaiki?
              <textarea
                autoFocus
                required
                minLength={5}
                maxLength={800}
                rows={2}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className="field mt-1 px-3 py-2 text-base font-normal"
              />
            </label>
            <div className="mt-2 flex flex-wrap gap-3">
              <button className="button-secondary disabled:opacity-60" disabled={pending}>
                {pending ? "Mengirim" : "Kirim permintaan"}
              </button>
              <button type="button" className="min-h-11 px-2 font-semibold underline underline-offset-4" onClick={() => setOpen(false)}>
                Batal
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="block min-h-11 font-semibold underline underline-offset-4" onClick={() => setOpen(true)}>
            {action ? "Ubah permintaan" : "Minta perbaikan"}
          </button>
        ))}
      <FormNote state={state} />
    </div>
  );
}

/** Lembar 20 indikator. Angka 1 sampai 4 mengisi dan berpindah; Ctrl+Enter menyimpan. */
export function ScoreForm({
  classId,
  sheet,
  results,
  target,
  dueNote,
  nextHref,
  disabled,
}: {
  classId: string;
  sheet: ScoreSheet;
  results: readonly SkillCell[];
  target: number;
  dueNote: string;
  nextHref: string | null;
  disabled: boolean;
}) {
  const initial = () =>
    Object.fromEntries(
      sheet.skills.flatMap((skill) => skill.indicators.map((indicator) => [indicator.id, indicator.score])),
    );
  const [scores, setScores] = useState<Record<string, number | null>>(initial);
  const [version, setVersion] = useState(sheet.version);
  const [dirty, setDirty] = useState(false);
  const { state, setState, pending, run } = useServerAction();
  useUnsavedWarning(dirty);
  if (version !== sheet.version && !dirty) {
    setVersion(sheet.version);
    setScores(initial());
  }

  const groups = sheet.skills.map((skill) => {
    const filled = skill.indicators.flatMap((indicator) => scores[indicator.id] ?? []);
    return { skill, filled, isPartial: filled.length > 0 && filled.length < skill.indicators.length };
  });
  const partial = groups.find((group) => group.isPartial);
  const filledCount = groups.reduce((sum, group) => sum + group.filled.length, 0);
  const canSave = !disabled && !pending && dirty && !partial && filledCount > 0;

  function save() {
    if (!canSave) return;
    run(
      () =>
        saveScores(classId, {
          stageId: sheet.stageId,
          studentId: sheet.student.id,
          version,
          scores: Object.entries(scores).flatMap(([indicatorId, score]) => (score === null ? [] : [{ indicatorId, score }])),
        }),
      () => setDirty(false),
    );
  }

  return (
    <form
      data-score-sheet
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          save();
        }
      }}
    >
      <p className="mb-4 hidden text-sm text-ink-soft md:block">
        Tekan 1 sampai 4 untuk mengisi dan pindah ke indikator berikutnya, panah atas dan bawah untuk berpindah, Ctrl+Enter untuk
        menyimpan.
      </p>
      {groups.map(({ skill, filled }, i) => {
        const result = results[i];
        return (
          <section
            key={skill.key}
            aria-label={skill.name}
            className="grid gap-x-8 gap-y-4 border-t border-line py-6 xl:grid-cols-[1fr_17rem]"
          >
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-6">
                <h2 className="text-lg font-bold tracking-tight">{skill.name}</h2>
                <p className="text-sm text-ink-soft tabular-nums">
                  {filled.length === INDICATORS_PER_SKILL ? (
                    <>
                      Rata-rata Dosen{" "}
                      <strong className="text-ink">
                        {formatNumber(filled.reduce((sum, score) => sum + score, 0) / INDICATORS_PER_SKILL, 2)}
                      </strong>
                    </>
                  ) : (
                    `${filled.length} dari ${INDICATORS_PER_SKILL} terisi`
                  )}
                </p>
              </div>
              {skill.performance && <p className="mb-3 text-sm text-ink-soft">{skill.performance}</p>}
              {skill.indicators.map((indicator) => (
                <ScoreRow
                  key={indicator.id}
                  name={indicator.id}
                  label={indicator.name}
                  description={indicator.description}
                  levels={skill.levels.map((level) => level.label)}
                  value={scores[indicator.id] ?? null}
                  disabled={disabled}
                  onChange={(score) => {
                    setScores((current) => ({ ...current, [indicator.id]: score }));
                    setDirty(true);
                    setState({});
                  }}
                />
              ))}
            </div>
            <aside aria-label={`Hasil dan rubrik ${skill.name}`} className="text-sm xl:border-l xl:border-line xl:pl-6">
              <ResultSummary result={result} target={target} />
              {result.canFinalize && !disabled && (
                <div className="mt-3">
                  <ActionButton
                    action={() =>
                      finalizeScores(classId, { stageId: sheet.stageId, studentId: sheet.student.id, skillKey: result.key })
                    }
                  >
                    Tetapkan Skor Akhir
                  </ActionButton>
                </div>
              )}
              {!result.canFinalize && (result.status === "WAITING_PEER" || result.status === "PROVISIONAL") && (
                <p className="mt-2 text-ink-soft">{dueNote}</p>
              )}
              <details className="mt-3" open={i === 0}>
                <summary className="min-h-11 cursor-pointer py-2 font-semibold">Rubrik {skill.name.toLowerCase()}</summary>
                <dl className="space-y-2">
                  {skill.levels.map((level) => (
                    <div key={level.score}>
                      <dt className="font-semibold">
                        {level.score}. {level.label}
                      </dt>
                      <dd className="text-ink-soft">{level.descriptor}</dd>
                    </div>
                  ))}
                </dl>
                {skill.evidence && <p className="mt-3 text-ink-soft">Bukti yang dilihat: {skill.evidence}</p>}
              </details>
            </aside>
          </section>
        );
      })}
      <div className="sticky bottom-[var(--demo-bar,0px)] z-10 -mx-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line bg-paper px-4 py-3 sm:mx-0 sm:px-0">
        <button className="button-primary disabled:opacity-60" disabled={!canSave}>
          {pending ? "Menyimpan" : "Simpan skor"}
        </button>
        {nextHref && (
          <Link href={nextHref} className="flex min-h-11 items-center font-semibold underline underline-offset-4">
            Mahasiswa berikutnya
          </Link>
        )}
        <div className="min-w-0 text-sm">
          {partial ? (
            <p className="font-semibold text-amber">Lengkapi lima indikator {partial.skill.name}.</p>
          ) : (
            <FormNote state={state} />
          )}
        </div>
      </div>
    </form>
  );
}

function ResultSummary({ result, target }: { result: SkillCell; target: number }) {
  const show = (value: number | null) => (value === null ? "Belum ada" : formatNumber(value, 2));
  return (
    <div>
      <p className="font-semibold">Hasil tersimpan</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{show(result.finalScore)}</p>
      {result.metTarget === null ? (
        <Status tone="idle">{RESULT_STATUS[result.status]}</Status>
      ) : (
        <Status tone={result.metTarget ? "done" : "warn"}>
          {RESULT_STATUS[result.status]}, {result.metTarget ? "memenuhi" : "di bawah"} target {formatNumber(target, 1)}
        </Status>
      )}
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 text-ink-soft tabular-nums">
        <dt>Dosen, bobot {LECTURER_WEIGHT * 100}%</dt>
        <dd className="text-ink">{show(result.lecturerAvg)}</dd>
        <dt>
          Sejawat ({result.peerCount}), bobot {PEER_WEIGHT * 100}%
        </dt>
        <dd className="text-ink">{show(result.peerAvg)}</dd>
        <dt>Penilaian diri, tanpa bobot</dt>
        <dd className="text-ink">{show(result.selfAvg)}</dd>
      </dl>
      {result.finalizedAt && (
        <p className="mt-2 text-ink-soft">
          Ditetapkan {result.finalizedBy ?? "Dosen"}, {formatWibShort(result.finalizedAt)}.
          {result.peerAvg === null && " Memakai skor Dosen 100%."}
        </p>
      )}
    </div>
  );
}
