"use client";

import { useEffect, useState } from "react";
import { aiNoteAction, deleteAiNoteAction, sharedFieldAction } from "@/app/mahasiswa/actions";
import type { SaveOutcome, SharedField, WorkView } from "@/server/student/team";
import { ConfirmDialog } from "./confirm-dialog";
import { shortWhen } from "./format";
import { ErrorText } from "./ui";
import { useAction } from "./use-action";

type Conflict<T> = Extract<SaveOutcome<T>, { saved: false }>;

/** Rekan menyimpan lebih dulu. Kedua versi terlihat; tidak ada yang hilang diam-diam. */
function ConflictNote({ conflict, theirs, onUseTheirs, onKeepMine }: { conflict: Conflict<unknown>; theirs: string; onUseTheirs: () => void; onKeepMine: () => void }) {
  return (
    <div role="alert" className="mt-3 border-l-2 border-amber pl-4">
      <p className="font-semibold">
        {conflict.changedBy ?? "Rekan tim"} mengubah isian ini
        {conflict.changedAt ? ` ${shortWhen(conflict.changedAt)}` : ""}, setelah Anda mulai menulis.
      </p>
      <p className="mt-2 whitespace-pre-line text-ink-soft">{theirs || "Isian dikosongkan."}</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" className="button-secondary" onClick={onUseTheirs}>
          Pakai versi tim
        </button>
        <button type="button" className="button-secondary" onClick={onKeepMine}>
          Ganti dengan tulisan saya
        </button>
      </div>
    </div>
  );
}

export function SharedFieldEditor({
  workId,
  field,
  label,
  hint,
  value,
  isEditable,
  isUrl = false,
}: {
  workId: string;
  field: SharedField;
  label: string;
  hint?: string;
  value: string;
  isEditable: boolean;
  isUrl?: boolean;
}) {
  const { run, isPending, error, setError } = useAction();
  const [base, setBase] = useState(value);
  const [draft, setDraft] = useState(value);
  const [conflict, setConflict] = useState<Conflict<string> | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const isDirty = draft !== base;

  // Versi baru dari server langsung dipakai selama tidak ada tulisan yang belum disimpan.
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (!isDirty) {
      setBase(value);
      setDraft(value);
    }
  }
  useEffect(() => {
    if (!isDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty]);

  function save(from: string) {
    setIsSaved(false);
    if (isUrl && draft.trim() && !/^https?:\/\/\S+$/i.test(draft.trim())) {
      return setError("Tautan harus diawali https:// atau http://.");
    }
    run(
      () => sharedFieldAction({ workId, field, value: draft, base: from }),
      (outcome) => {
        if (!outcome.saved) return setConflict(outcome);
        setConflict(null);
        setBase(outcome.value);
        setDraft(outcome.value);
        setIsSaved(true);
      },
    );
  }

  if (!isEditable) {
    return (
      <div>
        <h3 className="font-semibold">{label}</h3>
        {isUrl && /^https?:\/\//i.test(value) ? (
          <a href={value} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center break-all text-emerald underline underline-offset-4">
            {value}
          </a>
        ) : (
          <p className="mt-1 max-w-[68ch] whitespace-pre-line text-ink-soft">{value || "Tidak diisi"}</p>
        )}
      </div>
    );
  }
  const id = `isian-${field}`;
  const control = {
    id,
    value: draft,
    maxLength: 5000,
    "aria-describedby": hint ? `${id}-petunjuk` : undefined,
    onChange: (event: { target: { value: string } }) => {
      setIsSaved(false);
      setDraft(event.target.value);
    },
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(base);
      }}
    >
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-petunjuk`} className="text-ink-soft">
          {hint}
        </p>
      )}
      {isUrl ? (
        <input {...control} type="text" inputMode="url" placeholder="https://" className="field mt-2 placeholder:text-ink-soft" />
      ) : (
        <textarea {...control} rows={4} className="field mt-2 field-sizing-content min-h-28 py-3" />
      )}
      {conflict ? (
        <ConflictNote
          conflict={conflict}
          theirs={conflict.current ?? ""}
          onUseTheirs={() => {
            setBase(conflict.current ?? "");
            setDraft(conflict.current ?? "");
            setConflict(null);
          }}
          onKeepMine={() => save(conflict.current ?? "")}
        />
      ) : (
        <div className="mt-2 flex min-h-12 flex-wrap items-center gap-4">
          {(isDirty || isPending) && (
            <button className="button-secondary" disabled={isPending}>
              {isPending ? "Menyimpan…" : `Simpan ${label.toLowerCase()}`}
            </button>
          )}
          <span role="status" className="text-sm text-ink-soft">
            {isSaved && !isDirty ? "Tersimpan untuk tim." : isDirty && !isPending ? "Belum disimpan" : ""}
          </span>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

type Note = WorkView["aiNotes"][number];
const NOTE_FIELDS = [
  { key: "tool", label: "Alat yang dipakai" },
  { key: "assistedPart", label: "Bagian yang dibantu" },
  { key: "verification", label: "Pemeriksaan oleh tim" },
] as const;

export function AiNotes({ workId, notes, isEditable }: { workId: string; notes: readonly Note[]; isEditable: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const { run, isPending, error } = useAction();
  return (
    <div>
      {notes.length === 0 && (
        <p className="mb-4 max-w-[60ch] text-ink-soft">
          Belum ada catatan. Bila tim tidak memakai AI, tulis &quot;Tidak memakai AI&quot; di ketiga isian.
        </p>
      )}
      <ul className="divide-y divide-line border-y border-line empty:hidden">
        {notes.map((note) => (
          <li key={note.id} className="py-4">
            {editing === note.id ? (
              <NoteForm key={`${note.tool}${note.assistedPart}${note.verification}`} workId={workId} note={note} onClose={() => setEditing(null)} />
            ) : (
              <>
                <dl className="grid gap-x-8 gap-y-2 md:grid-cols-3">
                  {NOTE_FIELDS.map(({ key, label }) => (
                    <div key={key}>
                      <dt className="text-sm text-ink-soft">{label}</dt>
                      <dd className="font-medium">{note[key]}</dd>
                    </div>
                  ))}
                </dl>
                {isEditable && (
                  <div className="flex gap-5 text-sm font-semibold">
                    <button className="min-h-11 underline underline-offset-4" onClick={() => setEditing(note.id)}>
                      Ubah catatan
                    </button>
                    <ConfirmDialog
                      trigger={
                        <button className="min-h-11 text-ink-soft underline underline-offset-4" disabled={isPending}>
                          Hapus catatan
                        </button>
                      }
                      title="Hapus catatan AI ini?"
                      description="Isinya tetap tercatat di riwayat perubahan tim."
                      confirmLabel="Hapus catatan"
                      onConfirm={() => run(() => deleteAiNoteAction(note.id))}
                    />
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
      <ErrorText>{error}</ErrorText>
      {isEditable &&
        (editing === "baru" ? (
          <div className="mt-5">
            <NoteForm workId={workId} note={null} onClose={() => setEditing(null)} />
          </div>
        ) : (
          <button className="button-secondary mt-4" onClick={() => setEditing("baru")}>
            Tambah catatan AI
          </button>
        ))}
    </div>
  );
}

function NoteForm({ workId, note, onClose }: { workId: string; note: Note | null; onClose: () => void }) {
  const { run, isPending, error } = useAction();
  const [draft, setDraft] = useState({ tool: note?.tool ?? "", assistedPart: note?.assistedPart ?? "", verification: note?.verification ?? "" });
  const [conflict, setConflict] = useState<Conflict<typeof draft> | null>(null);
  const [base] = useState(draft);
  const save = (from: typeof draft | null) =>
    run(
      () => aiNoteAction({ workId, note: draft, ...(note && from ? { edit: { id: note.id, base: from } } : {}) }),
      (outcome) => (outcome.saved ? onClose() : setConflict(outcome)),
    );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save(base);
      }}
    >
      <div className="grid gap-4 md:grid-cols-3">
        {NOTE_FIELDS.map(({ key, label }) => (
          <label key={key} className="grid content-start gap-2 font-semibold">
            {label}
            <textarea
              required
              minLength={2}
              maxLength={1000}
              rows={3}
              value={draft[key]}
              onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
              className="field py-3 font-normal"
            />
          </label>
        ))}
      </div>
      {conflict ? (
        <ConflictNote
          conflict={conflict}
          theirs={conflict.current ? NOTE_FIELDS.map(({ key }) => conflict.current![key]).join("\n") : "Catatan ini sudah dihapus."}
          onUseTheirs={onClose}
          onKeepMine={() => (conflict.current ? save(conflict.current) : run(() => aiNoteAction({ workId, note: draft }), onClose))}
        />
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button className="button-secondary" disabled={isPending}>
            {isPending ? "Menyimpan…" : "Simpan catatan"}
          </button>
          <button type="button" className="min-h-11 px-2 font-semibold text-ink-soft" onClick={onClose}>
            Batal
          </button>
        </div>
      )}
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
