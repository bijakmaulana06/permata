"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useRef, type ReactNode } from "react";

/**
 * Lembar putih yang naik menutup dunia 3D dan membesar sampai memenuhi layar. Teks ikut
 * diskalakan, jadi tidak pernah terpotong. Selama layar tertutup, adegan boleh berganti waktu.
 */
export function Sheet({ children, className = "" }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      gsap.registerPlugin(ScrollTrigger);
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        const sheet = root.current!;
        gsap.fromTo(
          sheet,
          { scale: 0.9, borderTopLeftRadius: 32, borderTopRightRadius: 32 },
          { scale: 1, borderTopLeftRadius: 0, borderTopRightRadius: 0, ease: "none", scrollTrigger: { trigger: sheet, start: "top 96%", end: "top 6%", scrub: true } },
        );
      });
    },
    { scope: root },
  );
  return (
    <div ref={root} data-lembar className={`relative z-20 origin-top bg-surface text-ink ${className}`}>
      {children}
    </div>
  );
}
