"use client";

import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { UnitView } from "@/server/student/learning";
import { useDataSaver } from "./data-saver";
import { ForumSection } from "./forum-section";
import { clock } from "./format";
import { SegmentPlayer } from "./player/segment-player";
import { QuestionCard } from "./question-card";
import { ReadingSection } from "./reading-section";
import { FacetBar, Status, type Tone } from "./ui";

if (typeof window !== "undefined") gsap.registerPlugin(Flip);

const CLOSING = "penutup";
type Active = number | typeof CLOSING;

function initialActive({ step, segments }: UnitView): Active {
  if (step.kind === "WATCH" || step.kind === "ANSWER") return step.order;
  return step.kind === "CLOSING" ? CLOSING : (segments[0]?.order ?? CLOSING);
}

export function UnitWorkspace({ initial }: { initial: UnitView }) {
  const [view, setView] = useState(initial);
  const [active, setActive] = useState<Active>(() => initialActive(initial));
  /** Video terlipat menjadi satu baris selama mahasiswa mengerjakan soalnya. */
  const [isFolded, setIsFolded] = useState(initial.step.kind === "ANSWER");
  const { isOn: isDataSaver } = useDataSaver();

  const segment = view.segments.find((item) => item.order === active) ?? null;
  const question = segment ? segment.question : view.closing.question;
  const isQuestionFirst = segment !== null && question !== null && isFolded;

  // GSAP Flip: panel video menyusut menjadi satu baris dan kartu soal terbuka di bawahnya.
  const stage = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const before = useRef<Flip.FlipState | null>(null);
  const capture = useCallback(() => {
    if (stage.current) before.current = Flip.getState(stage.current);
  }, []);
  useLayoutEffect(() => {
    const state = before.current;
    before.current = null;
    if (!state || !stage.current) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      Flip.from(state, {
        targets: stage.current,
        duration: 0.25,
        ease: "power2.out",
        // Ukuran kembali mengikuti isi, bukan angka piksel dari animasi.
        onComplete: () => gsap.set(stage.current, { clearProps: "all" }),
      });
      if (card.current) gsap.from(card.current, { y: 24, autoAlpha: 0, duration: 0.25, ease: "power2.out", clearProps: "all" });
    }
    if (isQuestionFirst) card.current?.focus({ preventScroll: true });
    stage.current.scrollIntoView({ block: "nearest" });
  }, [isQuestionFirst, active]);

  const onCompleted = useCallback(
    (next: UnitView) => {
      capture();
      setIsFolded(true);
      setView(next);
    },
    [capture],
  );
  const open = (target: Active) => {
    capture();
    setIsFolded(view.segments.find((item) => item.order === target)?.question?.status === "OPEN");
    setActive(target);
  };

  const nextSegment = segment && view.segments.find((item) => item.order === segment.order + 1);
  const next = nextSegment
    ? { label: `Lanjut ke segmen ${nextSegment.order}`, go: () => open(nextSegment.order) }
    : segment && view.closing.question
      ? { label: "Lanjut ke soal penutup", go: () => open(CLOSING) }
      : !segment
        ? { label: "Lanjut ke bacaan", go: () => document.getElementById("bacaan")?.scrollIntoView() }
        : null;

  const segmentTone = (item: UnitView["segments"][number]): Tone =>
    item.status === "NEEDS_GUIDANCE" ? "attention" : item.status === "PASSED" ? "done" : item.isPlayable ? "active" : "idle";
  const closingTone: Tone =
    view.closing.status === "PASSED" ? "done" : view.closing.status === "NEEDS_GUIDANCE" ? "attention" : view.closing.question ? "active" : "idle";
  const finished = view.segments.filter((item) => item.status !== "OPEN").length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-12">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-12">
        <div className="min-w-0">
          <FacetBar
            parts={[...view.segments.map(segmentTone), closingTone]}
            label={`${finished} dari ${view.segments.length} segmen tuntas`}
          />
          <div ref={stage} className="mt-5 scroll-mt-28 overflow-hidden">
            {segment && isQuestionFirst ? (
              <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 rounded-lg bg-ink px-5 py-2 text-paper">
                <span className="font-semibold">
                  Segmen {segment.order}: {segment.title}
                </span>
                <button
                  type="button"
                  className="min-h-11 text-sm font-semibold underline underline-offset-4"
                  onClick={() => {
                    capture();
                    setIsFolded(false);
                  }}
                >
                  Putar ulang segmen
                </button>
              </div>
            ) : (
              segment &&
              view.video && (
                <>
                  <h2 className="mb-3 text-xl font-bold tracking-tight">
                    Segmen {segment.order}: {segment.title}
                  </h2>
                  <SegmentPlayer
                    key={`${segment.id}-${segment.isWatched}`}
                    segment={segment}
                    video={view.video}
                    onCompleted={onCompleted}
                  />
                </>
              )
            )}
          </div>
          {segment && !isQuestionFirst && segment.transcript.length > 0 && (
            // Mode Hemat Kuota: transkrip selalu terbuka, tanpa tombol.
            <Transcript key={isDataSaver ? "hemat" : "biasa"} lines={segment.transcript} isAlwaysOpen={isDataSaver} />
          )}
          {segment && isQuestionFirst && isDataSaver && <Transcript lines={segment.transcript} isAlwaysOpen />}
          {question ? (
            <div ref={card} tabIndex={-1} className="mt-7 outline-none">
              <QuestionCard
                key={question.id}
                question={question}
                title={segment ? `Soal segmen ${segment.order}` : "Soal penutup"}
                onAnswered={setView}
                next={next}
              />
            </div>
          ) : (
            segment &&
            !segment.isWatched && (
              <p className="mt-6 text-ink-soft">Satu soal terbuka setelah segmen ini selesai diputar.</p>
            )
          )}
        </div>

        <aside className="grid content-start gap-10">
          <nav aria-label="Segmen video">
            <h2 className="font-bold">
              Video {Math.round((view.video?.durationSec ?? 0) / 60)} menit, {view.segments.length + 1} soal
            </h2>
            <ol className="mt-3 divide-y divide-line border-y border-line">
              {view.segments.map((item) => (
                <StepButton
                  key={item.id}
                  isActive={active === item.order}
                  isEnabled={item.isPlayable}
                  onOpen={() => open(item.order)}
                  title={`${item.order}. ${item.title}`}
                  tone={segmentTone(item)}
                  status={
                    item.status === "PASSED"
                      ? "Selesai"
                      : item.status === "NEEDS_GUIDANCE"
                        ? "Selesai, perlu bimbingan"
                        : item.isWatched
                          ? "Jawab soalnya"
                          : item.isPlayable
                            ? item.watchedSec > 0
                              ? `Berhenti di ${clock(item.watchedSec)}`
                              : `${Math.round((item.endSec - item.startSec) / 60)} menit`
                            : `Terbuka setelah segmen ${item.order - 1}`
                  }
                />
              ))}
              <StepButton
                isActive={active === CLOSING}
                isEnabled={view.closing.question !== null}
                onOpen={() => open(CLOSING)}
                title="Soal penutup"
                tone={closingTone}
                status={
                  view.closing.status === "PASSED"
                    ? "Selesai"
                    : view.closing.status === "NEEDS_GUIDANCE"
                      ? "Selesai, perlu bimbingan"
                      : view.closing.question
                        ? "Siap dijawab"
                        : "Terbuka setelah semua segmen"
                }
              />
            </ol>
          </nav>
          <ReadinessList view={view} />
        </aside>
      </div>
      <ReadingSection view={view} onChange={setView} />
      <ForumSection view={view} onChange={setView} />
    </div>
  );
}

function StepButton({
  title,
  status,
  tone,
  isActive,
  isEnabled,
  onOpen,
}: {
  title: string;
  status: string;
  tone: Tone;
  isActive: boolean;
  isEnabled: boolean;
  onOpen: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        disabled={!isEnabled}
        aria-current={isActive ? "step" : undefined}
        className={`flex min-h-14 w-full flex-col justify-center py-2.5 text-left enabled:hover:underline ${
          isActive ? "font-bold" : "font-medium"
        } disabled:text-ink-soft`}
      >
        {title}
        <Status tone={tone}>{status}</Status>
      </button>
    </li>
  );
}

function Transcript({ lines, isAlwaysOpen }: { lines: readonly string[]; isAlwaysOpen: boolean }) {
  const text = (
    <div className="grid max-w-[68ch] gap-2">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </div>
  );
  if (isAlwaysOpen) {
    return (
      <section aria-label="Transkrip" className="mt-6">
        <h3 className="mb-2 font-semibold">Transkrip</h3>
        {text}
      </section>
    );
  }
  return (
    <details className="mt-4">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">Baca transkrip</summary>
      {text}
    </details>
  );
}

/** Daftar periksa hidup: diperbarui dari hitungan server setelah setiap langkah. */
function ReadinessList({ view }: { view: UnitView }) {
  const { missing, label, isReady, needsReinforcement } = view.readiness;
  const total = view.segments.length;
  const watched = view.segments.filter((item) => item.isWatched).length;
  const answered = view.segments.filter((item) => item.status !== "OPEN").length + (view.closing.status !== "OPEN" ? 1 : 0);
  const rows = [
    { key: "VIDEO", name: "Video", detail: `${watched} dari ${total} segmen` },
    { key: "QUIZ", name: "Kuis", detail: `${answered} dari ${total + 1} soal` },
    { key: "READING", name: "Bacaan", detail: missing.includes("READING") ? "Belum ditandai" : "Sudah dibaca" },
    { key: "FORUM", name: "Pertanyaan forum", detail: missing.includes("FORUM") ? "Belum dikirim" : "Terkirim" },
  ] as const;
  return (
    <section aria-labelledby="kesiapan">
      <h2 id="kesiapan" className="font-bold">
        Kesiapan Anda
      </h2>
      <p role="status" className="mt-1">
        <Status tone={!isReady ? "idle" : needsReinforcement ? "attention" : "done"}>{label}</Status>
      </p>
      <ul className="mt-3 divide-y divide-line border-y border-line">
        {rows.map((row) => {
          const isDone = !missing.includes(row.key);
          return (
            <li key={row.key} className="flex min-h-12 items-center gap-3">
              <svg viewBox="0 0 20 20" className={`size-5 shrink-0 ${isDone ? "text-emerald" : "text-control"}`} aria-hidden="true">
                <path d="M6 3h8l4 5-8 9-8-9z" fill={isDone ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                {isDone && <path d="M7 9l2.2 2.3L13.2 7" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />}
              </svg>
              <span className="flex-1 font-medium">{row.name}</span>
              <span className="text-sm text-ink-soft">{row.detail}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
