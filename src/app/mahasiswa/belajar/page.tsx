import type { Metadata } from "next";
import Link from "next/link";
import { shortWhen } from "@/components/mahasiswa/format";
import { FacetBar, Status } from "@/components/mahasiswa/ui";
import { listUnits, type UnitListItem } from "@/server/student/learning";
import { STEP_HASH } from "@/server/student/unit-step";
import { requireClass } from "../_lib/context";

export const metadata: Metadata = { title: "Belajar" };

function statusOf(unit: UnitListItem) {
  if (unit.isReady) return { tone: unit.needsReinforcement ? "attention" : "done", text: unit.label } as const;
  if (!unit.isOpen) {
    return { tone: "idle", text: unit.opensAt ? `Dibuka ${shortWhen(unit.opensAt)}` : "Belum dibagikan" } as const;
  }
  return { tone: "active", text: unit.doneParts > 0 ? "Belum Siap, sudah dimulai" : "Belum Siap" } as const;
}

export default async function LearnPage() {
  const { db, user, active } = await requireClass();
  const units = await listUnits(db, user, active.id);
  const current = units.find((unit) => unit.isOpen && !unit.isReady);

  return (
    <div>
      <h1 className="text-4xl font-bold tracking-tight">Belajar</h1>
      <p className="mt-3 max-w-[60ch] text-ink-soft">
        Unit dihitung Siap setelah video, kuis, bacaan, dan satu pertanyaan forum selesai.
      </p>
      {current && (
        <Link href={`/mahasiswa/belajar/${current.number}${STEP_HASH[current.step.kind]}`} className="button-primary mt-6">
          Lanjutkan unit {current.number}
        </Link>
      )}
      {units.length === 0 && <p className="mt-10 text-lg">Dosen belum menyusun unit untuk kelas ini.</p>}
      <ol className="mt-10 divide-y divide-line border-y border-line">
        {units.map((unit) => {
          const status = statusOf(unit);
          return (
            <li key={unit.id}>
              <Link
                href={`/mahasiswa/belajar/${unit.number}`}
                className="group grid grid-cols-[2.5rem_1fr] gap-x-3 gap-y-2 py-5 md:grid-cols-[3rem_1fr_16rem] md:items-center md:gap-x-6"
              >
                <span className={`text-2xl font-bold tabular-nums ${unit.isOpen ? "" : "text-ink-soft"}`}>{unit.number}</span>
                <span>
                  <span className="block text-lg font-semibold text-balance group-hover:underline">{unit.title}</span>
                  <span className="text-ink-soft">
                    Video {Math.round(unit.durationSec / 60)} menit
                    {unit.meeting && `, untuk pertemuan ${unit.meeting.number}`}
                  </span>
                </span>
                <span className="col-start-2 grid gap-2 md:col-start-3">
                  <Status tone={status.tone}>{status.text}</Status>
                  {unit.isOpen && !unit.isReady && (
                    <FacetBar
                      label={`${unit.doneParts} dari ${unit.totalParts} langkah selesai`}
                      parts={Array.from({ length: unit.totalParts }, (_, i) => (i < unit.doneParts ? "active" : "idle"))}
                    />
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
