"use client";

import { useState } from "react";
import { answerAction } from "@/app/mahasiswa/actions";
import { MAX_QUIZ_ATTEMPTS } from "@/lib/pedagogy-rules";
import type { QuestionView, UnitView } from "@/server/student/learning";
import { ErrorText, Status } from "./ui";
import { useAction } from "./use-action";

export function QuestionCard({
  question,
  title,
  onAnswered,
  next,
}: {
  question: QuestionView;
  title: string;
  onAnswered: (view: UnitView) => void;
  /** Langkah setelah soal selesai. */
  next: { label: string; go: () => void } | null;
}) {
  const { run, isPending, error } = useAction();
  const [choice, setChoice] = useState<string | null>(null);
  const isOpen = question.status === "OPEN";
  const last = question.answers.at(-1);
  const left = MAX_QUIZ_ATTEMPTS - question.attempts;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h3 className="font-semibold text-ink-soft">{title}</h3>
        {isOpen ? (
          <span className="text-sm text-ink-soft">
            {question.attempts === 0 ? "Tiga percobaan" : `Sisa ${left} percobaan`}
          </span>
        ) : question.status === "PASSED" ? (
          <Status tone="done">Terjawab benar</Status>
        ) : (
          <Status tone="attention">Perlu Bimbingan</Status>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!choice) return;
          run(
            () => answerAction({ questionId: question.id, optionId: choice, attemptNo: question.attempts + 1 }),
            ({ view }) => {
              setChoice(null);
              onAnswered(view);
            },
          );
        }}
      >
        <fieldset disabled={!isOpen || isPending}>
          <legend className="mt-2 text-xl leading-snug font-bold tracking-tight text-balance sm:text-2xl">{question.prompt}</legend>
          {isOpen && (
            <div className="mt-5 grid gap-2.5">
              {question.options.map((option) => (
                <label
                  key={option.id}
                  className="flex min-h-14 cursor-pointer items-center gap-3 rounded-lg border border-control bg-surface px-4 py-3 transition-colors hover:border-ink has-checked:border-emerald has-checked:ring-1 has-checked:ring-emerald"
                >
                  <input
                    type="radio"
                    name={`jawaban-${question.id}`}
                    checked={choice === option.id}
                    onChange={() => setChoice(option.id)}
                    className="size-5 shrink-0 accent-emerald"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          )}
        </fieldset>

        <div aria-live="polite">
          {last && (
            <div className={`mt-5 border-l-2 pl-4 ${last.isCorrect ? "border-emerald" : "border-amber"}`}>
              <p className="font-semibold">
                {last.isCorrect ? "Jawaban Anda" : isOpen ? "Petunjuk dari jawaban Anda" : "Jawaban terakhir Anda"}: {last.label}
              </p>
              <p className="mt-1">{last.feedback}</p>
              {question.status === "NEEDS_GUIDANCE" && (
                <p className="mt-2 text-ink-soft">
                  Tiga percobaan sudah dipakai. Anda tetap dapat melanjutkan, dan dosen akan membahas bagian ini di kelas.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-4">
          {isOpen ? (
            <button className="button-primary disabled:opacity-60" disabled={!choice || isPending}>
              {isPending ? "Memeriksa…" : question.attempts > 0 ? "Kirim jawaban lagi" : "Kirim jawaban"}
            </button>
          ) : (
            next && (
              <button type="button" className="button-primary" onClick={next.go}>
                {next.label}
              </button>
            )
          )}
          <ErrorText>{error}</ErrorText>
        </div>
      </form>
    </div>
  );
}
