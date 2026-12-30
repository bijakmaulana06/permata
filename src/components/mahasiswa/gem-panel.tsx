"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PermataMeaning } from "@/components/permata/makna-permata";
import { Permata16SvgFallback } from "@/components/permata/permata-16-svg";
import { PermataLegend } from "@/components/permata/permata-legend";
import type { Facet } from "@/components/permata/types";
import { useDataSaver } from "./data-saver";
import { newlyLit, readSeen, writeSeen } from "./sisi-baru";

/** Diunduh hanya bila Mode Hemat Kuota mati. */
const Permata3D = dynamic(() => import("@/components/permata/permata-16-facet").then((mod) => mod.Permata16Facet), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center text-sm text-ink-soft">Menyiapkan permata…</p>,
});

export function GemPanel({ facets, selected, classId }: { facets: readonly Facet[]; selected: number | null; classId: string }) {
  const router = useRouter();
  const { isOn } = useDataSaver();
  const open = (meetingNumber: number) => router.push(`/mahasiswa/pertemuan/${meetingNumber}`);
  const lit = facets.filter((facet) => facet.status === "COMPLETED" || facet.status === "NEEDS_GUIDANCE").map((facet) => facet.meetingNumber);
  const litKey = lit.join(",");
  // `null` sampai catatan kunjungan terakhir dibaca, supaya perayaan tidak terlewat oleh kanvas yang sudah jalan.
  const [celebrate, setCelebrate] = useState<readonly number[] | null>(null);
  useEffect(() => {
    const now = litKey ? litKey.split(",").map(Number) : [];
    const fresh = newlyLit(readSeen(classId), now);
    const timer = window.setTimeout(() => {
      setCelebrate(fresh);
      writeSeen(classId, now);
    });
    return () => window.clearTimeout(timer);
  }, [classId, litKey]);
  const Gem = isOn ? Permata16SvgFallback : Permata3D;

  return (
    <figure>
      {/* SVG setinggi isinya di ponsel, agar setiap faset cukup besar untuk disentuh. */}
      <div className={`min-w-0 overflow-x-clip ${isOn ? "sm:h-96" : "h-72 sm:h-96"}`}>
        {(isOn || celebrate) && (
          <Gem
            facets={facets}
            selected={selected}
            onFacetClick={open}
            celebrate={celebrate ?? undefined}
            hasIntro
            className={isOn ? "w-full sm:h-full" : "h-full w-full"}
          />
        )}
      </div>
      <figcaption className="mt-3 text-center">
        {celebrate && celebrate.length > 0 && (
          <span role="status" className="muncul mb-1 block text-lg font-bold text-emerald">
            {celebrate.length === 1 ? `Sisi ${celebrate[0]} baru saja menyala` : `${celebrate.length} sisi baru menyala`}
          </span>
        )}
        <span className="font-semibold">{lit.length} dari 16 sisi menyala.</span>{" "}
        <span className="text-ink-soft">Pilih satu sisi untuk membuka pertemuannya.</span>
        <PermataLegend className="mt-3 justify-center" />
        <PermataMeaning className="mt-2" />
      </figcaption>
    </figure>
  );
}
