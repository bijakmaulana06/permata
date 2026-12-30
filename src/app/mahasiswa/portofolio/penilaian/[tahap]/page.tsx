import type { Metadata } from "next";
import Link from "next/link";
import { AssessmentForm } from "@/components/mahasiswa/assessment-form";
import { getAssessment } from "@/server/student/assessment";
import { orNotFound, parseNumber, requireClass } from "../../../_lib/context";

export const metadata: Metadata = { title: "Penilaian diri dan sejawat" };

export default async function AssessmentPage({ params }: { params: Promise<{ tahap: string }> }) {
  const number = parseNumber((await params).tahap);
  const { db, user, active } = await requireClass();
  const view = await orNotFound(() => getAssessment(db, user, active.id, number));

  return (
    <>
      <header className="mb-10">
        <p className="text-ink-soft">
          <Link href="/mahasiswa/portofolio" className="underline underline-offset-4">
            Portofolio
          </Link>
          , tahap {view.stage.number} {view.stage.name.toLowerCase()}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-balance sm:text-4xl">Penilaian diri dan sejawat</h1>
        {!view.isEditable && view.isOpen && (
          <p className="mt-4 max-w-[60ch] border-l-2 border-control pl-4">
            Tahap ini sudah dikirim, jadi penilaian hanya dapat dibaca. Dosen dapat membukanya kembali lewat permintaan perbaikan.
          </p>
        )}
      </header>
      {view.isOpen ? (
        <AssessmentForm view={view} />
      ) : (
        <div className="max-w-xl">
          <p className="text-lg">Penilaian tahap {view.stage.number} terbuka setelah tim Anda lulus tahap {view.stage.number - 1}.</p>
          <Link href="/mahasiswa/tim" className="button-secondary mt-6">
            Buka ruang tim
          </Link>
        </div>
      )}
    </>
  );
}
