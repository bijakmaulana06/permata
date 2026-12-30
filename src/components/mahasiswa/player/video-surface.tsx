"use client";

import type Hls from "hls.js";
import { useEffect, useEffectEvent, useRef } from "react";
import type { SurfaceProps } from "./engine";

/** MP4 atau HLS. hls.js diunduh hanya bila browser tidak memutar HLS sendiri. */
export function VideoSurface({
  url,
  isHls,
  title,
  startSec,
  initialSec,
  onReady,
  onPlayingChange,
  onError,
}: SurfaceProps & { url: string; isHls: boolean; title: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const ready = useEffectEvent(onReady);
  const playing = useEffectEvent(onPlayingChange);
  const failed = useEffectEvent(onError);

  useEffect(() => {
    const video = ref.current!;
    let hls: Hls | null = null;
    let isGone = false;
    const seekTo = (seconds: number) => {
      video.currentTime = startSec + seconds;
    };
    const onLoaded = () => {
      seekTo(initialSec);
      ready({
        time: () => video.currentTime - startSec,
        play: () => void video.play().catch(() => failed("Browser menahan pemutaran. Tekan Putar sekali lagi.")),
        pause: () => video.pause(),
        seek: seekTo,
      });
    };
    const onPlay = () => playing(true);
    const onPause = () => playing(false);
    const lockRate = () => {
      if (video.playbackRate > 1) video.playbackRate = 1;
    };
    const onVideoError = () => failed("Video tidak dapat dimuat. Periksa koneksi, atau baca transkrip di bawah.");
    video.addEventListener("loadedmetadata", onLoaded, { once: true });
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("ratechange", lockRate);
    video.addEventListener("error", onVideoError);

    if (isHls && !video.canPlayType("application/vnd.apple.mpegurl")) {
      void import("hls.js").then(({ default: HlsPlayer }) => {
        if (isGone) return;
        if (!HlsPlayer.isSupported()) return failed("Browser ini belum mendukung video HLS. Baca transkrip di bawah.");
        hls = new HlsPlayer({ startPosition: startSec + initialSec });
        hls.on(HlsPlayer.Events.ERROR, (_event, data) => data.fatal && onVideoError());
        hls.loadSource(url);
        hls.attachMedia(video);
      }, onVideoError);
    } else {
      video.src = url;
    }
    return () => {
      isGone = true;
      hls?.destroy();
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("ratechange", lockRate);
      video.removeEventListener("error", onVideoError);
      video.removeAttribute("src");
      video.load();
    };
  }, [url, isHls, startSec, initialSec]);

  return <video ref={ref} playsInline preload="metadata" aria-label={title} className="h-full w-full bg-ink object-contain" />;
}
