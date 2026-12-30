"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import { sendValidation } from "@/app/validasi/[token]/actions";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { evaluateTeacherValidation, FEASIBILITY_LABEL } from "@/lib/pedagogy-rules";
import type { ValidationSheet } from "@/server/validation/sheet";
import { EMPTY_DRAFT, loadDraft, saveDraft, type Draft } from "./draft";
import { formatPercent } from "./format";
import { ScoreGrid } from "./score-grid";

const LEVELS = [
  [1, "Kurang"],
  [2, "Cukup"],
  [3, "Baik"],
  [4, "Sangat baik"],
] as const;
const MAX_TEXT = 2000;
const noSubscription = () => () => {};

interface FormProps {
  token: string;
  inviteId: string;
  aspects: ValidationSheet["aspects"];
}

/** Draf hanya ada di browser, jadi formulir dipasang ulang sekali setelah hidrasi. */
export function ValidationForm(props: FormProps) {
  const isClient = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );
  return <Sheet key={String(isClient)} {...props} isReady={isClient} initial={isClient ? loadDraft(props.inviteId) : EMPTY_DRAFT} />;
}

function Sheet({ token, inviteId, aspects, initial, isReady }: FormProps & { initial: Draft; isReady: boolean }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState<boolean | null>(initial === EMPTY_DRAFT ? null : true);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [tried, setTried] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  const scores = aspects.map((aspect) => draft.scores[aspect.id] ?? 0);
  const missing = aspects.filter((aspect) => !draft.scores[aspect.id]);
  const isFull = missing.length === 0;
  const total = scores.reduce((sum, score) => sum + score, 0);
  const result = isFull ? evaluateTeacherValidation(scores, draft.hasHazard) : null;
  const needsHazardNote = draft.hasHazard && draft.hazardNote.trim() === "";
  const label = result?.label ?? (draft.hasHazard ? FEASIBILITY_LABEL.HAZARD_VETO : null);

  function update(change: Partial<Draft>) {
    const next = { ...draft, ...change };
    setDraft(next);
    setSaved(saveDraft(inviteId, next));
    setError(undefined);
  }

  function review(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    setError(undefined);
    const target = missing[0] ? `skor-${missing[0].id}-1` : needsHazardNote ? "bahaya-penjelasan" : null;
    if (!target) return setConfirming(true);
    const field = form.current?.querySelector<HTMLElement>(`#${CSS.escape(target)}`);
    field?.focus({ preventScroll: true });
    field?.closest("fieldset, [data-field]")?.scrollIntoView({ block: "center" });
  }

  function send() {
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await sendValidation(token, {
          scores: aspects.map((aspect) => ({
            aspectId: aspect.id,
            score: draft.scores[aspect.id],
            suggestion: draft.suggestions[aspect.id] ?? "",
          })),
          hasHazard: draft.hasHazard,
          hazardNote: draft.hazardNote,
        });
        setError(state.error);
      } catch {
        setError("Koneksi terputus. Isian Anda aman di perangkat ini. Kirim lagi saat jaringan kembali.");
      }
    });
  }

  return (
    // Terkunci sampai draf dimuat, supaya ketukan awal di jaringan lambat tidak hilang.
    <form ref={form} onSubmit={review} noValidate inert={!isReady} aria-labelledby="judul-penilaian">
      <div className="mx-auto max-w-[68ch] px-4 pt-8 sm:px-6 lg:max-w-none lg:px-8 lg:pt-10">
        <h2 id="judul-penilaian" className="text-2xl font-bold tracking-tight">
          Penilaian Anda
        </h2>
        <p className="mt-2 text-ink-soft">
          Skor wajib untuk ketujuh aspek. Saran boleh dikosongkan. Isian tersimpan otomatis di perangkat ini.
        </p>

        <div className="mt-4 divide-y divide-line">
          {aspects.map((aspect) => {
            const score = draft.scores[aspect.id];
            const suggestion = draft.suggestions[aspect.id] ?? "";
            const isMissing = tried && !score;
            // Skor rendah hampir selalu memerlukan penjelasan, jadi kolomnya langsung terbuka.
            const showSuggestion = opened.has(aspect.id) || suggestion !== "" || (score !== undefined && score <= 2);
            return (
              <fieldset
                key={aspect.id}
                className="py-6"
                aria-describedby={`uraian-${aspect.id}${isMissing ? ` galat-${aspect.id}` : ""}`}
              >
                <legend className="float-left w-full text-lg font-bold">{aspect.name}</legend>
                <p id={`uraian-${aspect.id}`} className="clear-both mb-4 text-ink-soft">
                  {aspect.description}
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {LEVELS.map(([value, text]) => (
                    <label
                      key={value}
                      className="relative grid min-h-16 cursor-pointer content-center rounded-lg border border-control bg-surface px-1 text-center transition-colors hover:border-ink has-checked:border-emerald has-checked:bg-emerald has-checked:text-white has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-sapphire"
                    >
                      <input
                        type="radio"
                        id={`skor-${aspect.id}-${value}`}
                        name={`skor-${aspect.id}`}
                        value={value}
                        checked={score === value}
                        onChange={() => update({ scores: { ...draft.scores, [aspect.id]: value } })}
                        className="sr-only"
                      />
                      <span className="text-lg leading-tight font-bold tabular-nums">{value}</span>
                      <span className="text-[0.8125rem] leading-tight">{text}</span>
                    </label>
                  ))}
                </div>
                {isMissing && (
                  <p id={`galat-${aspect.id}`} className="mt-3 font-medium text-amber">
                    Pilih skor untuk aspek ini.
                  </p>
                )}
                {showSuggestion ? (
                  <div className="mt-4 grid gap-2">
                    <label htmlFor={`saran-${aspect.id}`} className="font-semibold">
                      Saran untuk {aspect.name.toLowerCase()}
                    </label>
                    <textarea
                      id={`saran-${aspect.id}`}
                      rows={3}
                      maxLength={MAX_TEXT}
                      autoFocus={opened.has(aspect.id) && suggestion === ""}
                      value={suggestion}
                      onChange={(event) =>
                        update({ suggestions: { ...draft.suggestions, [aspect.id]: event.target.value } })
                      }
                      className="field py-3"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    className="mt-2 min-h-11 font-semibold text-emerald underline underline-offset-4"
                    onClick={() => setOpened(new Set(opened).add(aspect.id))}
                  >
                    Tulis saran<span className="sr-only"> untuk {aspect.name.toLowerCase()}</span>
                  </button>
                )}
              </fieldset>
            );
          })}
        </div>

        <div data-field className="mb-8 rounded-lg border-2 border-amber bg-amber/10 p-4 sm:p-5">
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-lg font-bold">
            <input
              type="checkbox"
              checked={draft.hasHazard}
              onChange={(event) => update({ hasHazard: event.target.checked })}
              className="mt-0.5 size-6 shrink-0 accent-amber"
              aria-describedby="bahaya-akibat"
            />
            Terdapat kesalahan materi yang membahayakan siswa
          </label>
          <p id="bahaya-akibat" className="mt-2">
            Centang hanya bila produk tidak aman dipakai. Tim wajib memperbaikinya, berapa pun skor di atas.
          </p>
          {draft.hasHazard && (
            <div className="mt-4 grid gap-2">
              <label htmlFor="bahaya-penjelasan" className="font-semibold">
                Bagian mana yang berbahaya, dan mengapa?
              </label>
              <textarea
                id="bahaya-penjelasan"
                rows={4}
                required
                maxLength={MAX_TEXT}
                value={draft.hazardNote}
                onChange={(event) => update({ hazardNote: event.target.value })}
                aria-invalid={tried && needsHazardNote}
                aria-describedby={tried && needsHazardNote ? "bahaya-galat" : undefined}
                className="field py-3"
              />
              {tried && needsHazardNote && (
                <p id="bahaya-galat" className="font-medium text-amber">
                  Jelaskan bahayanya agar tim tahu apa yang harus diperbaiki.
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="border-t border-line bg-paper lg:sticky lg:bottom-0">
        <div className="mx-auto grid max-w-[68ch] gap-4 px-4 py-5 sm:grid-cols-[1fr_auto] sm:items-center sm:px-6 lg:max-w-none lg:px-8">
          <div className="flex items-center gap-4">
            <ScoreGrid scores={scores} isHazard={draft.hasHazard} />
            <div>
              <p className="text-sm text-ink-soft">
                Pratinjau, {isFull ? "belum dikirim" : `${aspects.length - missing.length} dari 7 aspek dinilai`}
              </p>
              <p className="text-xl font-bold tabular-nums">
                {total} dari 28{result && `, ${formatPercent(result.percent)}`}
              </p>
              <p className={`font-semibold empty:hidden ${draft.hasHazard ? "text-amber" : "text-emerald"}`}>{label}</p>
            </div>
          </div>
          <button className="button-primary" disabled={pending}>
            Kirim Validasi
          </button>
          <p aria-live="polite" className="text-sm text-ink-soft empty:hidden sm:col-span-2">
            {tried && missing.length > 0
              ? `Belum dinilai: ${missing.map((aspect) => aspect.name).join(", ")}.`
              : saved === false
                ? "Peramban ini tidak mengizinkan penyimpanan draf. Selesaikan penilaian sebelum menutup halaman."
                : null}
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Kirim validasi ini?"
        description={
          <>
            <p>
              Hasil Anda {total} dari 28. Kategori: <strong className="text-ink">{label}</strong>.
            </p>
            {draft.hasHazard && (
              <p className="font-medium text-amber">
                Produk akan berstatus Wajib Revisi Darurat. Tim dan dosen langsung menerima pemberitahuan.
              </p>
            )}
            <p>Validasi hanya dapat dikirim satu kali dan tidak dapat diubah setelahnya.</p>
          </>
        }
        confirmLabel="Kirim Validasi"
        pendingLabel="Mengirim…"
        pending={pending}
        error={error}
        onConfirm={send}
      />
    </form>
  );
}
