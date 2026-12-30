"use client";

import { useState } from "react";
import { forumAction } from "@/app/mahasiswa/actions";
import type { UnitView } from "@/server/student/learning";
import { ErrorText, Section } from "./ui";
import { useAction } from "./use-action";

export function ForumSection({ view, onChange }: { view: UnitView; onChange: (view: UnitView) => void }) {
  const { run, isPending, error } = useAction();
  const [draft, setDraft] = useState(view.ownPost ?? "");
  const [isEditing, setIsEditing] = useState(view.ownPost === null);
  return (
    <Section
      id="forum"
      title="Satu pertanyaan untuk forum"
      intro="Tulis satu hal yang belum jelas. Dosen memilih pertanyaan untuk dibahas pada 15 menit pertama di kelas."
    >
      {isEditing ? (
        <form
          className="max-w-[68ch]"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => forumAction({ unitId: view.id, body: draft }),
              (next) => {
                onChange(next);
                setIsEditing(false);
              },
            );
          }}
        >
          <label className="grid gap-2 font-semibold">
            Pertanyaan Anda
            <textarea
              required
              minLength={10}
              maxLength={1000}
              rows={4}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="field py-3 font-normal"
            />
          </label>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button className="button-primary" disabled={isPending}>
              {isPending ? "Mengirim…" : view.ownPost ? "Simpan pertanyaan" : "Kirim ke forum"}
            </button>
            {view.ownPost && (
              <button type="button" className="button-secondary" onClick={() => setIsEditing(false)}>
                Batal
              </button>
            )}
            <ErrorText>{error}</ErrorText>
          </div>
        </form>
      ) : (
        <div className="max-w-[68ch]">
          <p className="text-sm font-semibold text-emerald">Pertanyaan Anda sudah ada di forum.</p>
          <p className="mt-2 text-lg whitespace-pre-line">{view.ownPost}</p>
          <button type="button" className="button-secondary mt-4" onClick={() => setIsEditing(true)}>
            Ganti pertanyaan
          </button>
        </div>
      )}
      {view.ownPost !== null && view.classPosts.length > 0 && (
        <details className="mt-8 max-w-[68ch]">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
            Pertanyaan teman sekelas ({view.classPosts.length})
          </summary>
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {view.classPosts.map((post) => (
              <li key={post.id} className="py-3">
                <p className="whitespace-pre-line">{post.body}</p>
                <p className="mt-1 text-sm text-ink-soft">{post.author}</p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Section>
  );
}
