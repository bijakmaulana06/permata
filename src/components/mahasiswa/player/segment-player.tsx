"use client";

import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { reportWatch, SegmentView, startWatch, UnitView } from "@/server/student/learning";
import { useDataSaver } from "../data-saver";
import { clock } from "../format";
import { BoardSurface } from "./board-surface";
import type { Engine } from "./engine";
import { VideoSurface } from "./video-surface";
import { YouTubeSurface } from "./youtube-surface";

const REPORT_EVERY_SEC = 10;
/** Kelonggaran sebelum pemutar dikembalikan ke batas yang sudah diputar. */
const SEEK_SLACK_SEC = 1.5;
/** Laporan gagal selama ini berarti server tidak lagi mengakui waktu putar. */
const OFFLINE_LIMIT_SEC = 60;
const ENDPOINT = "/mahasiswa/belajar/kemajuan";

type Started = Awaited<ReturnType<typeof startWatch>>;
type Reported = Awaited<ReturnType<typeof reportWatch>>;

class Refused extends Error {}

async function post<T>(body: object): Promise<T> {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.ok) return data;
  if (response.status < 500) throw new Refused(data.error ?? "Permintaan ditolak.");
  throw new Error("Server belum menjawab.");
}
const pause = (seconds: number) => new Promise((resolve) => setTimeout(resolve, seconds * 1000));

export function SegmentPlayer({
  segment,
  video,
  onCompleted,
}: {
  segment: SegmentView;
  video: NonNullable<UnitView["video"]>;
  onCompleted: (view: UnitView) => void;
}) {
  const { isOn: isDataSaver } = useDataSaver();
  const [wantsVideo, setWantsVideo] = useState(false);
  const length = segment.endSec - segment.startSec;
  const canUseBoard = segment.transcript.length > 0;
  // Dalam Mode Hemat Kuota, papan teks menggantikan video sampai mahasiswa memintanya.
  const source = isDataSaver && !wantsVideo && canUseBoard ? "CAPTION_BOARD" : video.source;

  const [initialSec] = useState(segment.isWatched ? 0 : Math.min(segment.watchedSec, length - 1));
  const [isPlaying, setIsPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [phase, setPhase] = useState<"idle" | "starting" | "saving">("idle");
  const [time, setTime] = useState(initialSec);
  const [frontier, setFrontier] = useState(segment.isWatched ? length : initialSec);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const engine = useRef<Engine | null>(null);
  const token = useRef<string | null>(null);
  const limit = useRef(frontier);
  const lastReport = useRef(0);
  const sending = useRef<Promise<Reported | null> | null>(null);
  const isFinishing = useRef(false);
  const isMounted = useRef(true);

  const moveFrontier = useCallback((seconds: number) => {
    limit.current = seconds;
    setFrontier(seconds);
  }, []);

  const report = useCallback(
    (positionSec: number) => {
      if (!token.current) return Promise.resolve(null);
      sending.current ??= post<Reported>({ segmentId: segment.id, token: token.current, positionSec })
        .then((result) => {
          token.current = result.token;
          lastReport.current = performance.now();
          return result;
        })
        .finally(() => {
          sending.current = null;
        });
      return sending.current;
    },
    [segment.id],
  );

  /** Segmen habis diputar: minta pengesahan server, tunggu bila jam server masih kurang. */
  const finish = useCallback(async () => {
    if (isFinishing.current) return;
    isFinishing.current = true;
    engine.current?.pause();
    setPhase("saving");
    for (let failures = 0; isMounted.current && failures < 5; ) {
      try {
        await sending.current?.catch(() => null);
        const result = await report(length);
        if (!result) break;
        if (result.completed && result.view) {
          setPhase("idle");
          isFinishing.current = false;
          return onCompleted(result.view);
        }
        setNotice("Mencocokkan waktu putar dengan server…");
        await pause(Math.min(30, result.waitSec + 0.5));
      } catch (error) {
        if (error instanceof Refused) {
          setProblem(error.message);
          break;
        }
        failures += 1;
        setProblem("Koneksi terputus. Kemajuan segmen ini sedang dicoba simpan kembali…");
        await pause(failures * 3);
      }
    }
    isFinishing.current = false;
    if (isMounted.current) setPhase("idle");
  }, [length, onCompleted, report]);

  const tick = useEffectEvent(() => {
    const now = engine.current?.time() ?? 0;
    if (!segment.isWatched && now > limit.current + SEEK_SLACK_SEC + 0.5) {
      engine.current?.seek(limit.current);
      setNotice("Bagian berikutnya terbuka setelah diputar.");
      return;
    }
    if (!segment.isWatched && now > limit.current) moveFrontier(Math.min(now, length));
    setTime(Math.min(length, Math.max(0, now)));
    if (now >= length - 0.3) {
      if (segment.isWatched) engine.current?.pause();
      else void finish();
      return;
    }
    if (segment.isWatched || sending.current) return;
    const silence = (performance.now() - lastReport.current) / 1000;
    if (silence > OFFLINE_LIMIT_SEC) {
      engine.current?.pause();
      setProblem("Koneksi terputus. Putar lagi setelah jaringan kembali; kemajuan terakhir Anda tetap tersimpan.");
    } else if (silence >= REPORT_EVERY_SEC) {
      void report(now)
        .then((result) => {
          if (!result) return;
          setProblem(null);
          if (result.acceptedSec < now - 3) {
            moveFrontier(result.acceptedSec);
            engine.current?.seek(result.acceptedSec);
            setNotice(`Dilanjutkan dari ${clock(result.acceptedSec)}, bagian terakhir yang tersimpan.`);
          }
        })
        .catch((error) => {
          if (!(error instanceof Refused)) return;
          engine.current?.pause();
          setProblem(error.message);
        });
    }
  });

  useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => tick(), 250);
    return () => clearInterval(timer);
  }, [isPlaying]);

  useEffect(() => {
    isMounted.current = true;
    // Tab ditutup atau pindah halaman: kirim posisi terakhir tanpa menunggu jawaban.
    const flush = () => {
      if (!token.current || !engine.current || segment.isWatched) return;
      const body = JSON.stringify({ segmentId: segment.id, token: token.current, positionSec: limit.current });
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "application/json" }));
    };
    window.addEventListener("pagehide", flush);
    return () => {
      isMounted.current = false;
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [segment.id, segment.isWatched]);

  async function toggle() {
    const player = engine.current;
    if (!player) return;
    setNotice(null);
    setProblem(null);
    if (isPlaying) {
      player.pause();
      if (!segment.isWatched) void report(limit.current).catch(() => null);
      return;
    }
    if (segment.isWatched) {
      if (player.time() >= length - 0.5) player.seek(0);
      return player.play();
    }
    setPhase("starting");
    try {
      const started = await post<Started>({ segmentId: segment.id });
      token.current = started.token;
      lastReport.current = performance.now();
      if (started.acceptedSec > limit.current) moveFrontier(started.acceptedSec);
      player.play();
    } catch (error) {
      setProblem(error instanceof Refused ? error.message : "Koneksi terputus. Periksa jaringan, lalu putar kembali.");
    }
    setPhase("idle");
  }

  function seek(target: number) {
    const allowed = Math.min(Math.max(0, target), limit.current);
    setNotice(target > limit.current + 0.5 ? "Bagian berikutnya terbuka setelah diputar." : null);
    engine.current?.seek(allowed);
    setTime(allowed);
  }

  const surface = {
    startSec: segment.startSec,
    endSec: segment.endSec,
    initialSec,
    onReady: (next: Engine) => {
      engine.current = next;
      setIsReady(true);
      setProblem(null);
    },
    onPlayingChange: setIsPlaying,
    onError: setProblem,
  };
  const title = `Segmen ${segment.order}: ${segment.title}`;
  const percent = (value: number) => `${(value / length) * 100}%`;

  return (
    <div>
      <div className="aspect-[4/3] w-full overflow-hidden rounded-lg sm:aspect-video">
        {source === "CAPTION_BOARD" || !video.url ? (
          <BoardSurface key="papan" {...surface} lines={segment.transcript} />
        ) : source === "YOUTUBE" ? (
          <YouTubeSurface key="youtube" {...surface} url={video.url} title={title} />
        ) : (
          <VideoSurface key="video" {...surface} url={video.url} isHls={source === "HLS"} title={title} />
        )}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <input
          type="range"
          min={0}
          max={length}
          step={1}
          value={Math.floor(time)}
          onChange={(event) => seek(Number(event.target.value))}
          disabled={!isReady || phase === "saving"}
          aria-label="Posisi putar"
          aria-valuetext={`${clock(time)} dari ${clock(length)}`}
          className="h-11 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:size-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-ink [&::-moz-range-track]:h-2 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-(image:--isi) [&::-webkit-slider-runnable-track]:h-2 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-(image:--isi) [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:size-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-ink"
          style={
            {
              "--isi": `linear-gradient(to right, var(--color-emerald) ${percent(time)}, var(--color-control) ${percent(time)} ${percent(frontier)}, var(--color-line) ${percent(frontier)})`,
            } as React.CSSProperties
          }
        />
        <span className="shrink-0 text-sm font-medium tabular-nums">
          {clock(time)} / {clock(length)}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={toggle}
          disabled={!isReady || phase !== "idle"}
          className={`${segment.isWatched ? "button-secondary" : "button-primary"} min-w-40 disabled:opacity-60`}
        >
          {phase === "saving"
            ? "Menyimpan…"
            : phase === "starting"
              ? "Menyiapkan…"
              : isPlaying
                ? "Jeda"
                : segment.isWatched
                  ? "Putar ulang"
                  : frontier > 1
                    ? "Lanjutkan segmen"
                    : "Putar segmen"}
        </button>
        <button type="button" onClick={() => seek(time - 10)} disabled={!isReady || time < 1} className="button-secondary disabled:opacity-50">
          Mundur 10 detik
        </button>
        {isDataSaver && video.source !== "CAPTION_BOARD" && canUseBoard && (
          <button
            type="button"
            onClick={() => {
              engine.current?.pause();
              setIsReady(false);
              setWantsVideo(!wantsVideo);
            }}
            className="min-h-11 text-sm font-semibold text-ink-soft underline underline-offset-4"
          >
            {wantsVideo ? "Kembali ke papan teks" : "Putar video asli (memakai kuota)"}
          </button>
        )}
      </div>
      <p role="status" className="mt-3 text-sm text-ink-soft empty:hidden">
        {notice}
      </p>
      {problem && (
        <p role="alert" className="mt-3 font-medium text-amber">
          {problem}
        </p>
      )}
    </div>
  );
}
