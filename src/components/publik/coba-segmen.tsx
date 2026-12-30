"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Flip } from "gsap/Flip";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Tabs } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { applyAttempt, canPlaySegment, MAX_QUIZ_ATTEMPTS, NO_ATTEMPT, type AttemptState } from "@/lib/pedagogy-rules";
import { CAPTION_SECONDS, LOW_ACCESS_GUIDE, SAMPLE_SEGMENTS } from "./contoh-segmen";
import { world } from "./dunia";
import { FractionFigure } from "./gambar-pecahan";

interface SegmentState {
  watched: boolean;
  attempt: AttemptState;
  /** Jawaban terakhir yang sudah diperiksa. */
  answered: number | null;
}
const FRESH: SegmentState = { watched: false, attempt: NO_ATTEMPT, answered: null };
const LAST = SAMPLE_SEGMENTS.length - 1;

/** `children` adalah judul bagian, supaya kabut di belakang teks mencakup judul dan tab sekaligus. */
export function SampleSegment({ children }: { children: ReactNode }) {
  return (
    <Tabs.Root defaultValue="segmen" onValueChange={() => requestAnimationFrame(() => ScrollTrigger.refresh())}>
      <div className="kabut mb-4 w-fit">
      {children}
      <Tabs.List aria-label="Pilih isi" className="flex w-fit flex-wrap gap-x-6 gap-y-1">
        {[
          ["segmen", "Coba segmen"],
          ["akses", "Panduan bila akses internet mahasiswa terbatas"],
        ].map(([value, label]) => (
          <Tabs.Trigger
            key={value}
            value={value}
            className="min-h-11 border-b-2 border-transparent text-left font-semibold data-[state=active]:border-ink"
          >
            {label}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      </div>
      <Tabs.Content value="segmen" forceMount className="relative z-10 data-[state=inactive]:hidden">
        <Player />
      </Tabs.Content>
      <Tabs.Content value="akses" forceMount className="relative z-10 data-[state=inactive]:hidden">
        <div className="lempeng p-6 sm:p-10 lg:min-h-[27rem]">
          <h3 className="judul-3 max-w-2xl">Kelas tetap siap walau jaringan tidak selalu ada</h3>
          <dl className="mt-8 grid gap-x-12 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {LOW_ACCESS_GUIDE.map((item) => (
              <div key={item.title}>
                <dt className="text-lg font-bold">{item.title}</dt>
                <dd className="mt-1 text-ink-soft">{item.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </Tabs.Content>
    </Tabs.Root>
  );
}

function Player() {
  const root = useRef<HTMLDivElement>(null);
  const flip = useRef<Flip.FlipState | null>(null);
  const [active, setActive] = useState(0);
  const [segments, setSegments] = useState<SegmentState[]>(() => SAMPLE_SEGMENTS.map(() => FRESH));

  const progress = segments.map((segment, i) => ({ order: i + 1, watched: segment.watched, question: segment.attempt.status }));
  const done = segments.filter((segment) => segment.attempt.status !== "OPEN").length;

  useEffect(() => {
    world.litStones = done;
    world.redraw();
  }, [done]);

  const open = (index: number) => {
    gsap.registerPlugin(Flip);
    flip.current = Flip.getState(root.current!.querySelectorAll("[data-lempeng]"));
    setActive(index);
  };

  useGSAP(
    () => {
      if (!flip.current) return;
      const state = flip.current;
      flip.current = null;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const panel = root.current!.querySelector<HTMLElement>(`[data-lempeng="${active}"]`)!;
      if (!reduced) {
        // Rak di layar lebar bertinggi tetap, jadi lempeng aman dilepas dari alur selama bergerak.
        const absolute = window.matchMedia("(min-width: 1024px)").matches;
        Flip.from(state, { duration: 0.6, ease: "power3.inOut", absolute, onComplete: () => ScrollTrigger.refresh() });
        gsap.from(panel.querySelector("[data-isi]"), { opacity: 0, duration: 0.3, delay: 0.38, clearProps: "opacity" });
      }
      panel.querySelector<HTMLElement>("[data-putar]")?.focus({ preventScroll: true });
    },
    { dependencies: [active], scope: root },
  );

  const update = (index: number, change: Partial<SegmentState>) =>
    setSegments((all) => all.map((segment, i) => (i === index ? { ...segment, ...change } : segment)));

  const restart = () => {
    setSegments(SAMPLE_SEGMENTS.map(() => FRESH));
    open(0);
  };

  return (
    <div ref={root}>
      <ol className="rak-lempeng max-lg:grid max-lg:gap-2">
        {SAMPLE_SEGMENTS.map((segment, i) => {
          const isActive = i === active;
          const unlocked = canPlaySegment(progress, i + 1);
          const status = segments[i].attempt.status;
          return (
            <li key={segment.title} data-lempeng={i} data-aktif={isActive} className="lempeng">
              {isActive ? (
                <ActiveSegment index={i} state={segments[i]} onChange={(change) => update(i, change)} onNext={i < LAST ? () => open(i + 1) : undefined} onRestart={restart} />
              ) : (
                <button
                  type="button"
                  disabled={!unlocked}
                  onClick={() => open(i)}
                  className="flex h-full w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors enabled:hover:bg-paper disabled:cursor-not-allowed lg:flex-col lg:px-0 lg:py-5"
                >
                  <span className="judul-tegak font-bold">
                    {i + 1}. {segment.title}
                  </span>
                  <span className={`text-sm font-medium lg:text-center ${status === "PASSED" ? "text-emerald" : status === "NEEDS_GUIDANCE" ? "text-amber" : "text-ink-soft"}`}>
                    {status === "PASSED" ? "Tuntas" : status === "NEEDS_GUIDANCE" ? "Perlu bimbingan" : unlocked ? "Buka" : "Terkunci"}
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ActiveSegment({ index, state, onChange, onNext, onRestart }: {
  index: number;
  state: SegmentState;
  onChange: (change: Partial<SegmentState>) => void;
  onNext?: () => void;
  onRestart: () => void;
}) {
  const segment = SAMPLE_SEGMENTS[index];
  const [caption, setCaption] = useState(state.watched ? 2 : -1);
  const [playing, setPlaying] = useState(false);
  const [transcript, setTranscript] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const tween = useRef<gsap.core.Tween | null>(null);
  const finish = useRef(onChange);
  useEffect(() => {
    finish.current = onChange;
  });

  useEffect(() => () => void tween.current?.kill(), []);

  const play = () => {
    if (playing) {
      tween.current?.pause();
      return setPlaying(false);
    }
    setPlaying(true);
    setTranscript(false);
    if (tween.current && tween.current.progress() < 1) return void tween.current.resume();
    setCaption(0);
    const clock = { t: 0 };
    tween.current = gsap.to(clock, {
      t: 3,
      duration: CAPTION_SECONDS * 3,
      ease: "none",
      onUpdate: () => {
        setCaption(Math.min(2, Math.floor(clock.t)));
        if (bar.current) bar.current.style.transform = `scaleX(${clock.t / 3})`;
      },
      onComplete: () => {
        setPlaying(false);
        finish.current({ watched: true });
      },
    });
  };
  const readTranscript = () => {
    tween.current?.kill();
    tween.current = null;
    setPlaying(false);
    setTranscript(true);
    setCaption(2);
    onChange({ watched: true });
  };

  return (
    <div data-isi className="grid h-full lg:min-w-[46rem] lg:grid-cols-2">
      <div className="flex flex-col bg-[#f4f1eb] p-5 sm:p-7">
        <p className="font-bold">
          {index + 1}. {segment.title}
        </p>
        <div className="grid flex-1 place-items-center py-4 lg:py-2">
          <FractionFigure scene={index} step={Math.max(0, caption)} />
        </div>
        {transcript ? (
          <ul className="space-y-1.5">
            {segment.captions.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        ) : (
          <p aria-live="polite" className="min-h-[5.25rem] text-lg leading-snug font-semibold text-balance">
            {caption < 0 ? "Putar segmen ini untuk membuka soalnya." : segment.captions[caption]}
          </p>
        )}
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div ref={bar} className="h-full origin-left bg-ink" style={{ transform: `scaleX(${state.watched ? 1 : 0})` }} />
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <button type="button" data-putar onClick={play} className="button-secondary min-w-28">
            {playing ? "Jeda" : state.watched ? "Putar ulang" : caption >= 0 ? "Lanjutkan" : "Putar segmen"}
          </button>
          {!transcript && (
            <button type="button" onClick={readTranscript} className="min-h-11 font-medium underline underline-offset-4">
              Baca transkrip
            </button>
          )}
        </div>
      </div>
      <Quiz index={index} state={state} onChange={onChange} onNext={onNext} onRestart={onRestart} />
    </div>
  );
}

function Quiz({ index, state, onChange, onNext, onRestart }: Parameters<typeof ActiveSegment>[0]) {
  const { question, options } = SAMPLE_SEGMENTS[index];
  const { attempt, answered, watched } = state;
  const [choice, setChoice] = useState<number | null>(null);
  const resolved = attempt.status !== "OPEN";
  const left = MAX_QUIZ_ATTEMPTS - attempt.attempts;

  if (!watched) {
    return (
      <div className="grid place-content-center p-7 text-center text-ink-soft max-lg:min-h-40">
        <p className="max-w-60">Soal terbuka setelah segmen selesai diputar atau transkripnya dibaca.</p>
      </div>
    );
  }
  const check = () => {
    if (choice === null) return;
    const { attempts, status } = applyAttempt(attempt, options[choice].correct);
    onChange({ attempt: { attempts, status }, answered: choice });
    if (status === "OPEN") setChoice(null);
  };

  return (
    <form
      className="flex flex-col p-5 sm:p-7"
      onSubmit={(event) => {
        event.preventDefault();
        check();
      }}
    >
      <fieldset disabled={resolved}>
        <legend className="text-lg leading-snug font-bold">{question}</legend>
        <div className="mt-3 divide-y divide-line">
          {options.map((option, i) => (
            <label key={option.label} className="flex min-h-12 cursor-pointer items-center gap-3 py-2 leading-snug has-disabled:cursor-default">
              <input
                type="radio"
                name={`contoh-${index}`}
                checked={(resolved ? answered : choice) === i}
                onChange={() => setChoice(i)}
                className="size-5 shrink-0 accent-emerald"
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div role="status" className="mt-3 min-h-16 flex-1">
        {answered !== null && (
          <p className={`font-medium ${attempt.status === "PASSED" ? "text-emerald" : "text-amber"}`}>{options[answered].feedback}</p>
        )}
        {attempt.status === "NEEDS_GUIDANCE" && (
          <p className="mt-1 text-ink-soft">
            Tiga percobaan sudah terpakai. Segmen berikutnya tetap terbuka, dan dosen melihat tanda perlu bimbingan pada bagian ini.
          </p>
        )}
        {resolved && !onNext && (
          <p className="mt-1 text-ink-soft">Di ruang belajar, unit dilanjutkan dengan soal penutup, bacaan, dan satu pertanyaan forum.</p>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4">
        {!resolved && (
          <>
            <button type="submit" disabled={choice === null} className="button-primary disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-soft">
              Periksa jawaban
            </button>
            <span className="text-ink-soft">Sisa {left} percobaan</span>
          </>
        )}
        {resolved &&
          (onNext ? (
            <button type="button" onClick={onNext} className="button-primary">
              Buka segmen {index + 2}
            </button>
          ) : (
            <button type="button" onClick={onRestart} className="button-secondary">
              Ulangi dari awal
            </button>
          ))}
      </div>
    </form>
  );
}

