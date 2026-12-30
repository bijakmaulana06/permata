import type { Metadata } from "next";
import { RubricForm } from "@/components/admin/rubric-form";
import { getRubric, listSkills, RUBRIC_SECTIONS } from "@/server/admin/rubric";
import { getDb } from "@/server/db";
import { requireCoordinatorPage } from "../guard";

export const metadata: Metadata = { title: "Rubrik" };

export default async function RubricPage({ searchParams }: { searchParams: Promise<{ bagian?: string }> }) {
  const user = await requireCoordinatorPage();
  const { bagian } = await searchParams;
  const section = RUBRIC_SECTIONS.find((item) => item === bagian) ?? RUBRIC_SECTIONS[0];
  const db = getDb();
  const [skills, view] = await Promise.all([listSkills(db), getRubric(db, user, section)]);
  const sections = [
    ...skills.map((skill) => ({ key: skill.key, name: skill.name })),
    { key: "STAGES", name: "Evaluasi tahap" },
    { key: "VALIDATION", name: "Validasi produk" },
  ];

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Rubrik</h1>
      <p className="mt-2 max-w-[65ch] text-ink-soft">
        {user.isDemoSandbox
          ? "Rubrik ini dipakai bersama oleh kelas nyata dan Mode Demo, sehingga di sini hanya dapat dibaca."
          : "Perubahan langsung berlaku di semua kelas, dan skor lama tetap menempel pada indikatornya. Perjelas kalimatnya, jangan mengganti maknanya di tengah semester."}
      </p>
      <div className="mt-8 grid gap-x-12 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label="Bagian rubrik" className="border-b border-line lg:sticky lg:top-20 lg:self-start lg:border-0">
          <ul className="flex flex-wrap gap-x-5 lg:grid lg:gap-0">
            {sections.map((item) => (
              <li key={item.key}>
                {/* Tautan biasa, agar browser memperingatkan bila ada suntingan yang belum disimpan. */}
                <a
                  href={`?bagian=${item.key}`}
                  aria-current={item.key === section ? "page" : undefined}
                  className={`flex min-h-11 items-center border-b-2 font-semibold whitespace-nowrap lg:border-b-0 lg:border-l-2 lg:pl-4 ${
                    item.key === section ? "border-emerald" : "border-transparent text-ink-soft hover:text-ink lg:border-line"
                  }`}
                >
                  {item.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">
          <h2 className="mb-6 text-2xl font-bold tracking-tight">{view.title}</h2>
          <RubricForm view={view} readOnly={user.isDemoSandbox} />
        </div>
      </div>
    </>
  );
}
