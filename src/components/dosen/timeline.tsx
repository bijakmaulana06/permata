"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { MIN_SEGMENT_SEC } from "@/lib/pedagogy-rules";
import { formatClock } from "@/server/lecturer/format";
import { isQuestionComplete, type SegmentDraft } from "@/server/lecturer/material-draft";

gsap.registerPlugin(useGSAP);

export interface KeyedSegment extends SegmentDraft {
  key: number;
}

/**
 * Garis waktu satu video. Batas antarsegmen dapat digeser dengan tetikus,
 * sentuhan, atau tombol panah (1 detik; Page Up dan Page Down 15 detik).
 */
export function Timeline({
  segments,
  durationSec,
  maxSegmentSec,
  selected,
  onSelect,
  onMove,
  disabled,
}: {
  segments: readonly KeyedSegment[];
  durationSec: number;
  maxSegmentSec: number;
  /** Indeks segmen, atau `segments.length` untuk soal penutup. */
  selected: number;
  onSelect: (index: number) => void;
  /** Memindahkan batas antara segmen `index` dan berikutnya. */
  onMove: (index: number, atSec: number) => void;
  disabled: boolean;
}) {
  const track = useRef<HTMLDivElement>(null);
  const shown = useRef<{ layout: string; boxes: Map<string, { left: number; width: number }> } | null>(null);
  const layout = segments.map((segment) => segment.key).join();

  // Setelah dibagi atau digabung, potongan bergerak dari tempat lamanya. Hanya
  // transform, clip-path, dan opacity yang disentuh; ukuran tetap milik React.
  useGSAP(() => {
    const tiles = gsap.utils.toArray<HTMLElement>("[data-segment]", track.current);
    const before = shown.current;
    shown.current = {
      layout,
      boxes: new Map(tiles.map((tile) => [tile.dataset.segment!, { left: tile.offsetLeft, width: tile.offsetWidth }])),
    };
    if (!before || before.layout === layout || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const tile of tiles) {
      const old = before.boxes.get(tile.dataset.segment!);
      const hidden = old ? Math.max(0, tile.offsetWidth - old.width) : 0;
      if (old && hidden === 0 && old.left === tile.offsetLeft) continue;
      gsap.fromTo(
        tile,
        { x: old ? old.left - tile.offsetLeft : -24, opacity: old ? 1 : 0, clipPath: `inset(0px ${hidden}px 0px 0px)` },
        {
          x: 0,
          opacity: 1,
          clipPath: "inset(0px 0px 0px 0px)",
          duration: 0.22,
          ease: "power2.out",
          overwrite: true,
          clearProps: "transform,opacity,clipPath",
        },
      );
    }
  });

  const percent = (sec: number) => `${(Math.min(sec, durationSec) / durationSec) * 100}%`;
  const bounds = (index: number) => ({
    min: segments[index].startSec + MIN_SEGMENT_SEC,
    max: segments[index + 1].endSec - MIN_SEGMENT_SEC,
  });
  function move(index: number, sec: number) {
    const { min, max } = bounds(index);
    if (max >= min) onMove(index, Math.round(Math.min(max, Math.max(min, sec))));
  }
  function onPointerMove(event: PointerEvent<HTMLElement>, index: number) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !track.current) return;
    const box = track.current.getBoundingClientRect();
    move(index, ((event.clientX - box.left) / box.width) * durationSec);
  }
  function onKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const at = segments[index].endSec;
    const { min, max } = bounds(index);
    const next = {
      ArrowLeft: at - 1,
      ArrowDown: at - 1,
      ArrowRight: at + 1,
      ArrowUp: at + 1,
      PageDown: at - 15,
      PageUp: at + 15,
      Home: min,
      End: max,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    move(index, next);
  }

  return (
    <div>
      <div ref={track} className="relative h-24 touch-pan-y select-none">
        {segments.map((segment, i) => {
          const length = segment.endSec - segment.startSec;
          const tooLong = length > maxSegmentSec;
          const complete = isQuestionComplete(segment.question);
          const active = selected === i;
          return (
            <button
              key={segment.key}
              type="button"
              data-segment={segment.key}
              aria-pressed={active}
              onClick={() => onSelect(i)}
              title={segment.title}
              style={{ left: percent(segment.startSec), width: `calc(${percent(length)} - 3px)` }}
              className={`absolute inset-y-0 flex flex-col justify-between overflow-hidden rounded-lg border-2 px-2 py-2 text-left sm:px-3 ${
                active ? "border-ink bg-ink text-white" : tooLong ? "border-amber bg-surface" : "border-line bg-surface hover:border-control"
              }`}
            >
              <span className="truncate text-sm font-semibold">
                {i + 1}
                <span className="hidden sm:inline">. {segment.title}</span>
              </span>
              <span className={`text-xs leading-tight font-medium tabular-nums sm:text-sm ${active ? "" : "text-ink-soft"}`}>
                {formatClock(length)}
                <span className={active ? "" : tooLong || !complete ? "text-amber" : "sr-only"}>
                  {tooLong ? " terlalu panjang" : complete ? " soal lengkap" : " tanpa soal"}
                </span>
              </span>
            </button>
          );
        })}
        {segments.slice(0, -1).map((segment, i) => {
          const { min, max } = bounds(i);
          return (
            <span
              key={segment.key}
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-disabled={disabled}
              aria-label={`Batas segmen ${i + 1} dan ${i + 2}`}
              aria-orientation="horizontal"
              aria-valuemin={min}
              aria-valuemax={max}
              aria-valuenow={segment.endSec}
              aria-valuetext={`Menit ${formatClock(segment.endSec)}`}
              onKeyDown={(event) => !disabled && onKeyDown(event, i)}
              onPointerDown={(event) => {
                if (disabled) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                event.currentTarget.focus();
              }}
              onPointerMove={(event) => onPointerMove(event, i)}
              style={{ left: percent(segment.endSec) }}
              className="group absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center rounded"
            >
              <span className="h-10 w-1.5 rounded-full border border-surface bg-control group-hover:bg-ink group-focus:bg-sapphire" />
            </span>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-sm text-ink-soft tabular-nums">
        <span>0:00</span>
        <span>{formatClock(durationSec)}</span>
      </div>
    </div>
  );
}
