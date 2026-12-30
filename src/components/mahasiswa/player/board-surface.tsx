"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { SurfaceProps } from "./engine";

const WORDS_PER_SEC = 2.6;

/** Papan teks bergerak: satu kalimat setiap kali, kata muncul mengikuti waktu putar. */
export function BoardSurface({
  lines,
  startSec,
  endSec,
  initialSec,
  onReady,
  onPlayingChange,
}: SurfaceProps & { lines: readonly string[] }) {
  const length = endSec - startSec;
  const [now, setNow] = useState(initialSec);
  const clock = useRef({ base: initialSec, since: null as number | null });
  const ready = useEffectEvent(onReady);
  const playing = useEffectEvent(onPlayingChange);

  useEffect(() => {
    const read = () => {
      const { base, since } = clock.current;
      return Math.min(length, since === null ? base : base + (performance.now() - since) / 1000);
    };
    const halt = () => {
      clock.current = { base: read(), since: null };
    };
    const timer = setInterval(() => setNow(read()), 200);
    ready({
      time: read,
      play() {
        if (clock.current.since === null) clock.current = { base: read(), since: performance.now() };
        playing(true);
      },
      pause() {
        halt();
        playing(false);
      },
      seek(seconds) {
        const isRunning = clock.current.since !== null;
        clock.current = { base: seconds, since: isRunning ? performance.now() : null };
        setNow(seconds);
      },
    });
    return () => clearInterval(timer);
  }, [length]);

  const span = length / Math.max(1, lines.length);
  const current = Math.min(lines.length - 1, Math.floor(now / span));
  const words = (lines[current] ?? "Segmen ini belum memiliki teks.").split(" ");
  const shown = (now - current * span) * WORDS_PER_SEC + 1;

  return (
    <div className="flex h-full flex-col bg-ink p-5 text-paper sm:p-8" aria-hidden="true">
      <p className="my-auto max-w-[26ch] text-[clamp(1.35rem,4.4vw,2.5rem)] leading-tight font-bold tracking-tight text-balance">
        {words.map((word, i) => (
          <span
            key={`${current}-${i}`}
            className={`transition-opacity duration-200 motion-reduce:opacity-100 ${i < shown ? "opacity-100" : "opacity-15"}`}
          >
            {word}{" "}
          </span>
        ))}
      </p>
      <div className="flex gap-1.5 px-1">
        {lines.map((line, i) => (
          <span key={line} className="h-1.5 flex-1 -skew-x-12 overflow-hidden rounded-[1px] bg-paper/20">
            <span
              className="block h-full origin-left bg-[#f2b84b]"
              style={{ transform: `scaleX(${Math.min(1, Math.max(0, now / span - i))})` }}
            />
          </span>
        ))}
      </div>
    </div>
  );
}
