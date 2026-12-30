import type { Metadata } from "next";
import Link from "next/link";
import { shortWhen } from "@/components/mahasiswa/format";
import { UnitWorkspace } from "@/components/mahasiswa/unit-workspace";
import { getUnitByNumber } from "@/server/student/learning";
import { orNotFound, parseNumber, requireClass } from "../../_lib/context";

type Props = { params: Promise<{ nomor: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Unit ${(await params).nomor}` };
}

export default async function UnitPage({ params }: Props) {
  const number = parseNumber((await params).nomor);
  const { db, user, active } = await requireClass();
  const unit = await orNotFound(() => getUnitByNumber(db, user, active.id, number));

  return (
    <>
      <header className="mb-8">
        <p className="text-ink-soft">
          <Link href="/mahasiswa/belajar" className="font-semibold underline underline-offset-4">
            Unit {unit.number}
          </Link>
          {unit.meeting && (
            <>
              {" "}
              untuk{" "}
              <Link href={`/mahasiswa/pertemuan/${unit.meeting.number}`} className="underline underline-offset-4">
                pertemuan {unit.meeting.number}
              </Link>
              {unit.meeting.startsAt && `, ${shortWhen(unit.meeting.startsAt)}`}
            </>
          )}
        </p>
        <h1 className="mt-2 max-w-[26ch] text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">{unit.title}</h1>
      </header>
      {unit.isOpen && unit.video ? (
        <UnitWorkspace key={unit.id} initial={unit} />
      ) : (
        <div className="max-w-xl border-t border-line pt-8">
          <h2 className="text-2xl font-bold tracking-tight">
            {unit.isOpen ? "Video unit ini belum tersedia" : unit.opensAt ? `Dibuka ${shortWhen(unit.opensAt)}` : "Unit ini belum dibagikan"}
          </h2>
          <p className="mt-3 text-ink-soft">{unit.description}</p>
          <Link href="/mahasiswa/belajar" className="button-secondary mt-6">
            Pilih unit lain
          </Link>
        </div>
      )}
      {unit.isOpen && (
        <section className="mt-12 border-t border-line pt-8">
          <h2 className="text-2xl font-bold tracking-tight">Terapkan pada proyek tim</h2>
          <p className="mt-3 max-w-[68ch]">{unit.fieldTask}</p>
          <Link href="/mahasiswa/tim" className="button-secondary mt-5">
            Buka ruang tim
          </Link>
        </section>
      )}
    </>
  );
}
