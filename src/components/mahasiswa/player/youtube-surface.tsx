"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import type { SurfaceProps } from "./engine";
import { youtubeId } from "./youtube-id";

interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  setPlaybackRate(rate: number): void;
  destroy(): void;
}
interface YouTubeApi {
  Player: new (
    element: HTMLElement,
    options: {
      host: string;
      videoId: string;
      width: string;
      height: string;
      playerVars: Record<string, string | number>;
      events: {
        onReady: () => void;
        onStateChange: (event: { data: number }) => void;
        onPlaybackRateChange: (event: { data: number }) => void;
        onError: () => void;
      };
    },
  ) => YouTubePlayer;
}
declare global {
  interface Window {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let api: Promise<YouTubeApi> | null = null;
function loadApi(): Promise<YouTubeApi> {
  api ??= new Promise((resolve, reject) => {
    if (window.YT?.Player) return resolve(window.YT);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT!);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.onerror = () => {
      api = null;
      script.remove();
      reject(new Error("YouTube tidak terjangkau"));
    };
    document.head.append(script);
  });
  return api;
}

/** Kendali bawaan YouTube dimatikan; pemutar segmen yang mengatur waktu. */
export function YouTubeSurface({
  url,
  title,
  startSec,
  initialSec,
  onReady,
  onPlayingChange,
  onError,
}: SurfaceProps & { url: string; title: string }) {
  const host = useRef<HTMLDivElement>(null);
  const ready = useEffectEvent(onReady);
  const playing = useEffectEvent(onPlayingChange);
  const failed = useEffectEvent(onError);

  useEffect(() => {
    let player: YouTubePlayer | null = null;
    let isGone = false;
    const videoId = youtubeId(url);
    const message = "Video YouTube tidak dapat dimuat. Periksa koneksi, atau baca transkrip di bawah.";
    if (!videoId) {
      failed("Alamat video YouTube tidak dikenal. Beri tahu dosen Anda.");
      return;
    }
    const container = host.current!;
    const target = document.createElement("div");
    container.append(target);
    loadApi().then(
      (yt) => {
        if (isGone) return;
        const created = new yt.Player(target, {
          host: "https://www.youtube-nocookie.com",
          videoId,
          width: "100%",
          height: "100%",
          playerVars: {
            controls: 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            playsinline: 1,
            start: Math.floor(startSec + initialSec),
            origin: window.location.origin,
          },
          events: {
            onReady: () =>
              ready({
                time: () => created.getCurrentTime() - startSec,
                play: () => created.playVideo(),
                pause: () => created.pauseVideo(),
                seek: (seconds) => created.seekTo(startSec + seconds, true),
              }),
            // 1 = memutar, 3 = menyangga; selain itu dianggap berhenti.
            onStateChange: ({ data }) => data !== 3 && playing(data === 1),
            onPlaybackRateChange: ({ data }) => data > 1 && created.setPlaybackRate(1),
            onError: () => failed(message),
          },
        });
        player = created;
      },
      () => !isGone && failed(message),
    );
    return () => {
      isGone = true;
      player?.destroy();
      container.replaceChildren();
    };
  }, [url, startSec, initialSec]);

  return <div ref={host} role="group" aria-label={title} className="h-full w-full bg-ink [&_iframe]:h-full [&_iframe]:w-full" />;
}
