"use client";

import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { markReadingAction } from "@/app/mahasiswa/actions";
import type { UnitView } from "@/server/student/learning";
import { ErrorText, Section, Status } from "./ui";
import { useAction } from "./use-action";

const PARTS: Components = {
  h1: ({ children }) => <h4 className="mt-6 text-lg font-bold">{children}</h4>,
  h2: ({ children }) => <h4 className="mt-6 text-lg font-bold">{children}</h4>,
  h3: ({ children }) => <h4 className="mt-6 text-lg font-bold">{children}</h4>,
  p: ({ children }) => <p className="mt-4 first:mt-0">{children}</p>,
  ul: ({ children }) => <ul className="mt-4 list-disc space-y-1.5 pl-6">{children}</ul>,
  ol: ({ children }) => <ol className="mt-4 list-decimal space-y-1.5 pl-6">{children}</ol>,
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer" className="font-semibold text-emerald underline underline-offset-4">
      {children}
    </a>
  ),
  // Gambar luar tidak dimuat otomatis; bacaan harus tetap ringan.
  img: ({ alt, src }) => (
    <a href={typeof src === "string" ? src : undefined} target="_blank" rel="noreferrer" className="underline">
      Gambar: {alt || "buka gambar"}
    </a>
  ),
  table: ({ children }) => (
    <div className="mt-5 overflow-x-auto" tabIndex={0} role="group" aria-label="Tabel bacaan">
      <table className="w-full border-collapse text-left text-[0.95rem]">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="min-w-36 border-b border-control py-2 pr-4 align-bottom font-semibold">{children}</th>,
  td: ({ children }) => <td className="min-w-36 border-b border-line py-2.5 pr-4 align-top">{children}</td>,
};

export function ReadingSection({ view, onChange }: { view: UnitView; onChange: (view: UnitView) => void }) {
  const { run, isPending, error } = useAction();
  return (
    <Section id="bacaan" title="Bacaan unit">
      {view.readings.length === 0 && <p className="text-ink-soft">Dosen belum menambahkan bacaan untuk unit ini.</p>}
      {view.readings.map((reading) => (
        <article key={reading.id} className="max-w-[68ch]">
          <h3 className="mb-4 text-xl font-bold">{reading.title}</h3>
          <div className="leading-relaxed">
            <Markdown remarkPlugins={[remarkGfm]} components={PARTS}>
              {reading.body}
            </Markdown>
          </div>
          {reading.discussionQuestion && (
            <p className="mt-6">
              <span className="font-semibold">Untuk didiskusikan: </span>
              {reading.discussionQuestion}
            </p>
          )}
          {reading.references && <p className="mt-3 text-sm text-ink-soft">Rujukan: {reading.references}</p>}
          <div className="mt-6 min-h-12">
            {reading.isRead ? (
              <Status tone="done">Sudah Anda baca</Status>
            ) : (
              <button className="button-primary" disabled={isPending} onClick={() => run(() => markReadingAction(reading.id), onChange)}>
                {isPending ? "Menyimpan…" : "Tandai sudah dibaca"}
              </button>
            )}
          </div>
        </article>
      ))}
      <ErrorText>{error}</ErrorText>
    </Section>
  );
}
