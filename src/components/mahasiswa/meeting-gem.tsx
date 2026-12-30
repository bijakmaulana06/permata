"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import type { Facet } from "@/components/permata/types";
import { useDataSaver } from "./data-saver";

const Permata3D = dynamic(() => import("@/components/permata/permata-16-facet").then((mod) => mod.Permata16Facet), { ssr: false });

const WIDE = "(min-width: 1024px)";
const subscribe = (listener: () => void) => {
  const list = window.matchMedia(WIDE);
  list.addEventListener("change", listener);
  return () => list.removeEventListener("change", listener);
};

/** Permata kecil yang berputar ke sisi pertemuan ini. Hanya di layar lebar dan di luar Mode Hemat Kuota. */
export function MeetingGem({ facets, number }: { facets: readonly Facet[]; number: number }) {
  const router = useRouter();
  const { isOn } = useDataSaver();
  const isWide = useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches, () => false);
  if (isOn || !isWide) return null;
  return (
    <figure className="h-72 w-full">
      <Permata3D facets={facets} selected={number} hasQuietLabel onFacetClick={(n) => router.push(`/mahasiswa/pertemuan/${n}`)} className="h-full w-full" />
    </figure>
  );
}
