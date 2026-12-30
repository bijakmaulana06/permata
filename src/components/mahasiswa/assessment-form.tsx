"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { assessmentAction } from "@/app/mahasiswa/actions";
import type { AssessmentView } from "@/server/student/assessment";
import { ErrorText, Status } from "./ui";
import { useAction } from "./use-action";

export function AssessmentForm({ view }: { view: AssessmentView }) {
  const { run, isPending, error, setError } = useAction();
  const [people, setPeople] = useState(view.people);
  const [activeId, setActiveId] = useState(() => (people.find((person) => !person.isComplete) ?? people[0]).id);
  const [savedId, setSavedId] = useState<string | null>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const person = people.find((item) => item.id === activeId)!;
  const total = view.skills.reduce((count, skill) => count + skill.indicators.length, 0);
  const filled = Object.keys(person.scores).length;
  const following = people.find((item) => item.id !== person.id && !item.isComplete);

  function open(id: string) {
    setActiveId(id);
    setError(null);
    top.current?.scrollIntoView();
    top.current?.focus({ preventScroll: true });
  }
  const setScore = (indicatorId: string, score: number) => {
    setSavedId(null);
    setPeople(people.map((item) => (item.id === person.id ? { ...item, scores: { ...item.scores, [indicatorId]: score } } : item)));
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-12">
      <nav aria-label="Orang yang dinilai" className="lg:sticky lg:top-24 lg:self-start">
        <ul className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:gap-0 lg:divide-y lg:divide-line lg:border-y lg:border-line">
          {people.map((item) => (
            <li key={item.id} className="shrink-0">
              <button
                type="button"
                aria-current={item.id === activeId ? "true" : undefined}
                onClick={() => open(item.id)}
                className={`flex min-h-14 w-full flex-col justify-center rounded-lg border px-4 py-2 text-left lg:rounded-none lg:border-0 lg:px-0 ${
                  item.id === activeId ? "border-ink font-bold" : "border-line font-medium"
                }`}
              >
                {item.isSelf ? "Diri sendiri" : item.name}
                <Status tone={item.isComplete ? "done" : "idle"}>{item.isComplete ? "Lengkap" : "Belum lengkap"}</Status>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(
            () => assessmentAction({ stageId: view.stage.id, studentId: person.id, scores: person.scores }),
            () => {
              setPeople((current) => current.map((item) => (item.id === person.id ? { ...item, isComplete: true } : item)));
              setSavedId(person.id);
            },
          );
        }}
      >
        <h2 ref={top} tabIndex={-1} className="scroll-mt-32 text-2xl font-bold tracking-tight outline-none">
          {person.isSelf ? "Penilaian diri" : `Penilaian untuk ${person.name}`}
        </h2>
        <p className="mt-2 max-w-[60ch] text-ink-soft">
          {person.isSelf
            ? "Nilai pekerjaan Anda sendiri dengan jujur. Hasilnya tidak masuk nilai akhir."
            : "Rekan Anda hanya melihat rata-rata tim, bukan siapa yang memberi skor."}
        </p>
        <fieldset disabled={!view.isEditable || isPending} className="mt-8 grid gap-10">
          {view.skills.map((skill) => (
            <section key={skill.key} aria-label={skill.name}>
              <h3 className="text-xl font-bold">{skill.name}</h3>
              {skill.focus && <p className="mt-1 max-w-[64ch] text-ink-soft">{skill.focus}</p>}
              <details className="mt-1">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold underline underline-offset-4">Arti skor 1 sampai 4</summary>
                <dl className="grid max-w-[68ch] gap-2 text-sm">
                  {skill.levels.map((level) => (
                    <div key={level.score}>
                      <dt className="inline font-semibold">
                        {level.score}, {level.label}:{" "}
                      </dt>
                      <dd className="inline text-ink-soft">{level.descriptor}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              <div className="mt-2 divide-y divide-line border-y border-line">
                {skill.indicators.map((indicator) => (
                  <fieldset key={indicator.id} className="grid items-center gap-x-6 gap-y-3 py-4 sm:grid-cols-[1fr_auto]">
                    <legend className="contents">
                      <span>
                        <span className="block font-semibold">{indicator.name}</span>
                        <span className="text-ink-soft">{indicator.description}</span>
                      </span>
                    </legend>
                    <div className="flex gap-2">
                      {skill.levels.map(({ score, label }) => (
                        <label
                          key={score}
                          title={label}
                          className="grid size-12 cursor-pointer place-items-center rounded-lg border border-control bg-surface font-bold tabular-nums transition-colors hover:border-ink has-checked:border-emerald has-checked:bg-emerald has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-sapphire"
                        >
                          <input
                            type="radio"
                            name={`${person.id}-${indicator.id}`}
                            className="sr-only"
                            aria-label={`${score}, ${label}`}
                            checked={person.scores[indicator.id] === score}
                            onChange={() => setScore(indicator.id, score)}
                          />
                          {score}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </section>
          ))}
        </fieldset>
        {view.isEditable && (
          <div className="sticky bottom-(--demo-bar,0px) mt-8 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line bg-paper py-3 sm:gap-x-5">
            {savedId === person.id && following ? (
              <button key="lanjut" type="button" className="button-primary" onClick={() => open(following.id)}>
                Lanjut menilai {following.isSelf ? "diri sendiri" : following.name}
              </button>
            ) : savedId === person.id ? (
              <Link key="tim" href={`/mahasiswa/tim?tahap=${view.stage.number}`} className="button-primary">
                Kembali ke ruang tim
              </Link>
            ) : (
              <button key="simpan" className="button-primary disabled:opacity-50" disabled={isPending || filled < total}>
                {isPending ? "Menyimpan…" : "Simpan penilaian"}
              </button>
            )}
            <span role="status" className="text-sm font-medium tabular-nums">
              {savedId === person.id ? "Penilaian tersimpan." : `${filled} dari ${total} indikator terisi`}
            </span>
            <ErrorText>{error}</ErrorText>
          </div>
        )}
      </form>
    </div>
  );
}
