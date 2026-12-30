"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { setWorld, subscribe, world } from "./dunia";
import { KEYFRAMES, sampleShot, shotFor } from "./kamera";
import { skyAt, skyCss } from "./langit";

const World3D = dynamic(() => import("./dunia-3d"), { ssr: false });

const media = (query: string) => ({
  subscribe: (listener: () => void) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", listener);
    return () => list.removeEventListener("change", listener);
  },
  get: () => window.matchMedia(query).matches,
});
const reducedMedia = media("(prefers-reduced-motion: reduce)");
const narrowMedia = media("(max-width: 767px)");
const visibility = {
  subscribe: (listener: () => void) => {
    document.addEventListener("visibilitychange", listener);
    return () => document.removeEventListener("visibilitychange", listener);
  },
  get: () => !document.hidden,
};

function hasWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return Boolean(context);
  } catch {
    return false;
  }
}

/** Satu dunia 3D di belakang seluruh halaman, digerakkan oleh satu ScrollTrigger. */
export function Stage({ children, className = "" }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const [gl, setGl] = useState<"off" | "loading" | "on">("off");
  const reduced = useSyncExternalStore(reducedMedia.subscribe, reducedMedia.get, () => false);
  const narrow = useSyncExternalStore(narrowMedia.subscribe, narrowMedia.get, () => false);
  const visible = useSyncExternalStore(visibility.subscribe, visibility.get, () => true);
  const covered = useSyncExternalStore(subscribe, () => world.covered, () => false);

  useEffect(() => {
    // Teks tampil lebih dulu; dunia 3D dimuat setelah halaman tenang.
    const start = () => setGl(hasWebGL() ? "loading" : "off");
    if (!("requestIdleCallback" in window)) {
      const timer = setTimeout(start, 200);
      return () => clearTimeout(timer);
    }
    const id = window.requestIdleCallback(start, { timeout: 1200 });
    return () => window.cancelIdleCallback(id);
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const element = root.current!;
    const markers = KEYFRAMES.map((key) => element.querySelector<HTMLElement>(`[data-kamera="${key.id}"]`)!);
    const sheets = [...element.querySelectorAll<HTMLElement>("[data-lembar]")];
    let at: number[] = [];
    let covers: { from: number; to: number }[] = [];
    let shots = KEYFRAMES.map((key) => shotFor(key, window.innerWidth / window.innerHeight));

    const update = () => {
      const scroll = window.scrollY;
      world.shot = sampleShot(shots, at, scroll, reduced);
      const colors = skyAt(world.shot.dusk);
      sky.current!.style.background = skyCss(colors);
      const { style } = veil.current!;
      const night = world.shot.dusk > 0.75;
      style.setProperty("--kiri", String(world.shot.left));
      style.setProperty("--kanan", String(world.shot.right));
      style.setProperty("--tirai", night ? "20 29 39" : "248 248 245");
      style.setProperty("--atas", colors.top.map(Math.round).join(" "));
      veil.current!.toggleAttribute("data-lembar-penuh", covers.some((cover) => scroll > cover.from - 24 && scroll < cover.to + window.innerHeight - 60));

      const first = KEYFRAMES.findIndex((key) => key.id === "fase-1");
      const half = (at[first + 1] - at[first]) / 2;
      const inside = scroll > at[first] - half && scroll < at[first + 5] + half * 1.2;
      const phase = inside ? Math.min(6, Math.max(1, Math.round((scroll - at[first]) / (half * 2)) + 1)) : 0;
      let pointIndex = 0;
      while (pointIndex < at.length - 1 && scroll > (at[pointIndex] + at[pointIndex + 1]) / 2) pointIndex += 1;
      const covered = covers.some((cover) => scroll > cover.from && scroll < cover.to);
      setWorld({ phase, covered, pointIndex, point: KEYFRAMES[pointIndex].id });
      const { innerHeight } = window;
      world.titleBehind = scroll < innerHeight;
      world.redraw();
    };
    const measure = () => {
      const scroll = window.scrollY;
      at = markers.map((marker) => marker.getBoundingClientRect().top + scroll);
      // Lembar sedang diskalakan dari tepi atas, jadi tingginya dibaca dari tata letak.
      covers = sheets.map((sheet) => {
        const top = sheet.getBoundingClientRect().top + scroll;
        return { from: top + 2, to: top + sheet.offsetHeight - window.innerHeight - 2 };
      });
      shots = KEYFRAMES.map((key) => shotFor(key, window.innerWidth / window.innerHeight));
      update();
    };

    const trigger = ScrollTrigger.create({ start: 0, end: "max", onUpdate: update, onRefresh: measure });
    measure();
    // Tinggi halaman berubah saat tab, segmen, atau huruf dimuat.
    let timer = 0;
    const observer = new ResizeObserver(() => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    });
    observer.observe(element);
    element.dataset.siap = "";
    // Judul di luar panggung tetap muncul saat pertama kali memasuki layar.
    const seen = new IntersectionObserver(
      (entries) =>
        entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
          (entry.target as HTMLElement).dataset.tampil = "";
          seen.unobserve(entry.target);
        }),
      { rootMargin: "0px 0px -12% 0px" },
    );
    element.querySelectorAll(".singkap").forEach((title) => seen.observe(title));

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      seen.disconnect();
      trigger.kill();
      setWorld({ phase: 0, covered: false });
    };
  }, [reduced]);

  useEffect(() => {
    if (reduced) {
      world.scrollTo = (y) => window.scrollTo({ top: y });
      return;
    }
    const lenis = new Lenis({ lerp: 0.11, anchors: true });
    const raf = (time: number) => lenis.raf(time * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(raf);
    gsap.ticker.lagSmoothing(0);
    world.scrollTo = (y) => lenis.scrollTo(y, { duration: 1.1 });
    world.setLocked = (locked) => (locked ? lenis.stop() : lenis.start());
    return () => {
      gsap.ticker.remove(raf);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      world.scrollTo = (y) => window.scrollTo({ top: y });
      world.setLocked = () => {};
    };
  }, [reduced]);

  const ready = useCallback(() => setGl("on"), []);
  const lost = useCallback(() => setGl("off"), []);

  return (
    <div ref={root} className={`publik ${className}`} data-gl={gl}>
      <div ref={sky} className="publik-langit" aria-hidden="true" />
      <div className="publik-cadangan" aria-hidden="true" />
      <div className="publik-kanvas" aria-hidden="true">
        {gl !== "off" && (
          <World3D reduced={reduced} narrow={narrow} active={visible && !covered} onReady={ready} onLost={lost} />
        )}
      </div>
      <div ref={veil} className="publik-tirai" aria-hidden="true">
        <div className="tirai-kiri" />
        <div className="tirai-kanan" />
        <div className="tirai-atas" />
        <div className="tirai-atas tirai-putih" />
      </div>
      {children}
    </div>
  );
}

