"use client";

import { useSyncExternalStore } from "react";
import { subscribe, world } from "./dunia";
import { Words } from "./kata";
import { CameraPoint } from "./titik";

export interface Chapter {
  /** Titik kamera di `kamera.ts`. */
  id: string;
  /** Tujuan tautan navigasi, bila bagian baru dimulai di sini. */
  anchor?: string;
  title: string;
  text: string;
  side: "kiri" | "kanan";
}

/** Jarak gulir antar babak, dalam persen tinggi layar. */
const STEP = 50;

/**
 * Teks dan bangunan sama-sama menetap di layar, lalu berganti babak demi babak.
 * Dengan begitu tidak ada gulungan yang hanya memperlihatkan pemandangan.
 */
export function Chapters({ chapters }: { chapters: Chapter[] }) {
  const point = useSyncExternalStore(subscribe, () => world.point, () => chapters[0].id);
  const found = chapters.findIndex((chapter) => chapter.id === point);
  const isPast = useSyncExternalStore(subscribe, () => world.pointIndex > world.indexOf(chapters[0].id), () => false);
  const active = found >= 0 ? found : isPast ? chapters.length - 1 : 0;

  return (
    <div className="lintasan relative" style={{ height: `${(chapters.length - 1) * STEP + 100}svh` }}>
      {chapters.map((chapter, i) => (
        <div key={chapter.id}>
          <CameraPoint id={chapter.id} top={`${i * STEP}svh`} />
          {chapter.anchor && <span id={chapter.anchor} className="absolute left-0" style={{ top: `${i * STEP}svh` }} />}
        </div>
      ))}
      <div className="panggung sticky top-0 z-20 mx-auto grid h-svh max-w-[88rem] items-end px-5 pb-[9svh] sm:px-10 lg:items-center lg:pb-0">
        {chapters.map((chapter, i) => (
          <article key={chapter.id} data-aktif={i === active} data-lewat={i < active} className={`babak kabut ${chapter.side === "kanan" ? "lg:justify-self-end" : ""}`}>
            <h2 className="judul-2">
              <Words>{chapter.title}</Words>
            </h2>
            <p className="isi-besar mt-5 max-w-[27rem]">{chapter.text}</p>
          </article>
        ))}
      </div>
      <noscript>
        <style>{`.lintasan{height:auto!important}.panggung{position:static!important;height:auto!important;display:block!important}.babak{visibility:visible!important;opacity:1!important;margin-block:3rem}`}</style>
      </noscript>
    </div>
  );
}
