"use client";

import { useRef, useSyncExternalStore } from "react";
import type { SyntaxPhase } from "@/generated/prisma/client";
import { subscribe, world } from "./dunia";
import { Words } from "./kata";
import { CameraPoint } from "./titik";

const MOMENTS = { BEFORE: "Sebelum kelas", DURING: "Saat kelas", AFTER: "Sesudah kelas" } as const;
/** Jarak gulir antar fase, dalam persen tinggi layar. */
const STEP = 48;

export function Phases({ phases }: { phases: SyntaxPhase[] }) {
  const root = useRef<HTMLDivElement>(null);
  const shared = useSyncExternalStore(subscribe, () => world.phase, () => 0);
  // Di luar bagian ini `phase` bernilai 0: sebelum bagian ini fase pertama siap, sesudahnya fase terakhir menetap.
  const isPast = useSyncExternalStore(subscribe, () => world.pointIndex > world.indexOf("fase-1"), () => false);
  const active = shared || (isPast ? phases.length : 1);

  const go = (number: number) => {
    const marker = root.current!.querySelector(`[data-kamera="fase-${number}"]`)!;
    world.scrollTo(marker.getBoundingClientRect().top + window.scrollY);
  };

  return (
    <div ref={root} className="fase-lintasan relative" style={{ height: `${(phases.length - 1) * STEP + 100}svh` }}>
      {phases.map((phase) => (
        <CameraPoint key={phase.number} id={`fase-${phase.number}`} top={`${(phase.number - 1) * STEP}svh`} />
      ))}
      <div className="fase-panggung sticky top-0 z-20 mx-auto flex h-svh max-w-[88rem] flex-col justify-end px-5 pt-24 pb-5 sm:px-10 sm:pb-9 lg:pt-28">
        <h2 className="max-w-[22rem] text-lg leading-snug font-semibold text-balance max-lg:sr-only">Enam fase, sebelum sampai sesudah kelas</h2>
        <div className="fase-tumpukan kabut mb-6 grid max-w-xl lg:max-w-[27rem] xl:max-w-xl items-end lg:mb-auto lg:mt-auto">
          {phases.map((phase) => (
            <article key={phase.number} className="fase-isi" data-aktif={phase.number === active} data-lewat={phase.number < active} aria-label={`Fase ${phase.number}, ${phase.name}`}>
              <h3 className="judul-2">
                <Words>{phase.name}</Words>
              </h3>
              <p className="mt-3 text-lg font-semibold sm:text-xl">{phase.duration}</p>
              <dl className="mt-4 space-y-3 sm:mt-6 tinggi:text-[1.0625rem] tinggi:leading-relaxed">
                <div>
                  <dt className="font-bold">Dosen</dt>
                  <dd>{phase.lecturerRole}</dd>
                </div>
                <div>
                  <dt className="font-bold">Mahasiswa</dt>
                  <dd>{phase.studentRole}</dd>
                </div>
                <div className="hidden sm:block">
                  <dt className="font-bold">Teknologi</dt>
                  <dd>{phase.technology}</dd>
                </div>
                <div>
                  <dt className="sr-only">Keterampilan yang dilatih</dt>
                  <dd className="font-medium text-emerald-deep">Melatih {phase.skills.join(", ").toLowerCase()}</dd>
                </div>
              </dl>
            </article>
          ))}
        </div>

        <div className="pil relative z-10 flex items-center gap-1 self-start p-1 max-sm:w-full max-sm:justify-between">
          <button type="button" onClick={() => go(active - 1)} disabled={active === 1} className="min-h-11 rounded-full px-3 sm:px-4 font-semibold enabled:hover:bg-paper disabled:text-control">
            Sebelumnya
          </button>
          <ol className="hidden items-center md:flex">
            {phases.map((phase) => (
              <li key={phase.number}>
                <button
                  type="button"
                  onClick={() => go(phase.number)}
                  aria-current={phase.number === active ? "step" : undefined}
                  title={`${phase.name}, ${MOMENTS[phase.moment].toLowerCase()}`}
                  className="size-11 rounded-full font-semibold tabular-nums hover:bg-paper aria-[current=step]:bg-ink aria-[current=step]:text-surface"
                >
                  <span className="sr-only">Fase </span>
                  {phase.number}
                </button>
              </li>
            ))}
          </ol>
          <p className="whitespace-nowrap px-1 text-ink-soft sm:px-2 tabular-nums md:hidden">
            {active} dari {phases.length}
          </p>
          <button type="button" onClick={() => go(active + 1)} disabled={active === phases.length} className="min-h-11 rounded-full px-3 sm:px-4 font-semibold enabled:hover:bg-paper disabled:text-control">
            Berikutnya
          </button>
        </div>
        <p className="sr-only" role="status">
          {shared > 0 && `Fase ${active} dari ${phases.length}: ${phases[active - 1].name}`}
        </p>
      </div>
      <noscript>
        <style>{`.fase-lintasan{height:auto!important}.fase-panggung{position:static!important;height:auto!important}.fase-tumpukan{display:block!important}.fase-isi{visibility:visible!important;opacity:1!important;margin-bottom:3rem}`}</style>
      </noscript>
    </div>
  );
}
