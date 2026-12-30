"use client";

import { useMemo, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { saveMaterial } from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import { MIN_SEGMENT_SEC, requiredQuestionCount } from "@/lib/pedagogy-rules";
import { formatClock, parseClock } from "@/server/lecturer/format";
import type { MaterialImpact } from "@/server/lecturer/material";
import {
  findDraftIssues,
  ISSUE_LABEL,
  ISSUE_ORDER,
  mergeDraft,
  normalizeVideoUrl,
  splitDraft,
  spreadEvenly,
  type MaterialDraftInput,
  type QuestionDraft,
  type ReadingDraft,
  type SegmentDraft,
  type VideoSource,
} from "@/server/lecturer/material-draft";
import { ConfirmDialog, useServerAction, useUnsavedWarning } from "./client";
import { Timeline, type KeyedSegment } from "./timeline";

const SOURCE_LABEL: Record<VideoSource, string> = {
  YOUTUBE: "YouTube (tidak publik)",
  MP4: "Berkas MP4",
  HLS: "Siaran HLS",
  CAPTION_BOARD: "Papan teks bergerak",
};

type Draft = Omit<MaterialDraftInput, "segments"> & { segments: KeyedSegment[] };
const plain = ({ segments, ...draft }: Draft): MaterialDraftInput => ({
  ...draft,
  segments: segments.map(({ key, ...segment }) => {
    void key;
    return { ...segment, transcript: segment.transcript.map((line) => line.trim()).filter(Boolean) };
  }),
});

export function MaterialEditor({
  classId,
  unit,
  disabled,
}: {
  classId: string;
  unit: { id: string; number: number; version: string; draft: MaterialDraftInput; learnerCount: number };
  disabled: boolean;
}) {
  const nextKey = useRef(1000);
  const keyed = (segments: SegmentDraft[], known: readonly KeyedSegment[] = []): KeyedSegment[] =>
    segments.map((segment) => ({
      ...segment,
      key: (segment as Partial<KeyedSegment>).key ?? known.find((k) => k.id && k.id === segment.id)?.key ?? (nextKey.current += 1),
    }));
  const [draft, setDraft] = useState<Draft>(() => ({
    ...unit.draft,
    segments: unit.draft.segments.map((segment, key) => ({ ...segment, key })),
  }));
  const [version, setVersion] = useState(unit.version);
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState(0);
  const [impact, setImpact] = useState<MaterialImpact | null>(null);
  const { state, setState, pending, run } = useServerAction();
  useUnsavedWarning(dirty);

  // Setelah tersimpan, server mengirim id untuk bagian baru. Draf yang masih
  // disunting tidak pernah ditimpa; versi lama akan ditolak server.
  if (version !== unit.version && !dirty) {
    setVersion(unit.version);
    setDraft({
      ...unit.draft,
      segments: unit.draft.segments.map((segment, i) => ({ ...segment, key: draft.segments[i]?.key ?? i })),
    });
  }

  const issues = useMemo(() => findDraftIssues(plain(draft)), [draft]);
  const patch = (data: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...data }));
    setDirty(true);
    setState({});
  };
  const patchSegment = (index: number, data: Partial<SegmentDraft>) =>
    patch({ segments: draft.segments.map((segment, i) => (i === index ? { ...segment, ...data } : segment)) });

  function setDuration(durationSec: number) {
    const last = draft.segments.at(-1)!;
    const fits = durationSec - last.startSec >= MIN_SEGMENT_SEC;
    patch({
      durationSec,
      segments: fits
        ? draft.segments.map((segment) => (segment === last ? { ...segment, endSec: durationSec } : segment))
        : keyed(spreadEvenly(draft.segments, durationSec)),
    });
  }

  function save(confirmed: boolean) {
    run(
      () => saveMaterial(classId, { unitId: unit.id, version, draft: plain(draft), confirmed }),
      (result) => {
        if (result.confirm) setImpact(result.confirm);
        else {
          setImpact(null);
          setDirty(false);
        }
      },
    );
  }

  const segment = draft.segments[selected];
  return (
    <div>
      <VideoFields draft={draft} patch={patch} setDuration={setDuration} disabled={disabled} />
      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">
          Video {formatClock(draft.durationSec)}, {draft.segments.length} segmen
        </h2>
        <label className="flex items-center gap-2 text-sm font-semibold">
          Panjang segmen paling lama
          <select
            value={draft.maxSegmentSec}
            disabled={disabled}
            onChange={(event) => patch({ maxSegmentSec: Number(event.target.value) })}
            className="field min-h-11 w-auto px-3"
          >
            {[...new Set([120, 180, 240, 300, 360, draft.maxSegmentSec])]
              .sort((a, b) => a - b)
              .map((sec) => (
                <option key={sec} value={sec}>
                  {formatClock(sec)}
                </option>
              ))}
          </select>
        </label>
      </div>
      <div className="mt-3">
        <Timeline
          segments={draft.segments}
          durationSec={draft.durationSec}
          maxSegmentSec={draft.maxSegmentSec}
          selected={selected}
          onSelect={setSelected}
          disabled={disabled}
          onMove={(index, atSec) =>
            patch({
              segments: draft.segments.map((item, i) =>
                i === index ? { ...item, endSec: atSec } : i === index + 1 ? { ...item, startSec: atSec } : item,
              ),
            })
          }
        />
        <button
          type="button"
          aria-pressed={!segment}
          onClick={() => setSelected(draft.segments.length)}
          className="mt-2 min-h-11 rounded-lg border-2 border-line bg-surface px-4 text-sm font-semibold hover:border-control aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
        >
          Soal penutup
        </button>
      </div>

      <div className="mt-8 grid items-start gap-x-10 gap-y-8 lg:grid-cols-[1fr_20rem]">
        <div className="min-w-0">
          {segment ? (
            <SegmentFields
              key={segment.key}
              index={selected}
              segment={segment}
              isLast={selected === draft.segments.length - 1}
              disabled={disabled}
              onChange={(data) => patchSegment(selected, data)}
              onSplit={(atSec) => patch({ segments: keyed(splitDraft(draft.segments, selected, atSec), draft.segments) })}
              onMerge={() => patch({ segments: keyed(mergeDraft(draft.segments, selected), draft.segments) })}
              next={draft.segments[selected + 1]}
            />
          ) : (
            <div>
              <h3 className="text-xl font-bold tracking-tight">Soal penutup kuis</h3>
              <p className="mt-1 text-sm text-ink-soft">Muncul setelah semua segmen selesai.</p>
              <QuestionFields
                name="penutup"
                question={draft.closing}
                disabled={disabled}
                onChange={(closing) => patch({ closing })}
              />
            </div>
          )}
        </div>
        <aside aria-label="Pemeriksaan materi" className="rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-20">
          <h3 className="text-lg font-bold tracking-tight">Sebelum dibagikan</h3>
          <ul className="mt-3 space-y-2.5 text-sm">
            {ISSUE_ORDER.filter((issue) =>
              issue === "VIDEO_URL" ? draft.source !== "CAPTION_BOARD" : issue !== "TRANSCRIPT_MISSING" || draft.source === "CAPTION_BOARD",
            ).map((issue) => {
              const open = issues.includes(issue);
              return (
                <li key={issue} className="grid grid-cols-[1.25rem_1fr] gap-x-2">
                  <span
                    aria-hidden
                    className={`flex size-5 items-center justify-center rounded-full text-xs font-bold text-white ${open ? "bg-amber" : "bg-emerald"}`}
                  >
                    {open ? "!" : "✓"}
                  </span>
                  <span className={open ? "font-semibold" : "text-ink-soft"}>
                    {ISSUE_LABEL[issue]}
                    <span className="sr-only">{open ? ", belum terpenuhi" : ", terpenuhi"}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4 text-sm text-ink-soft">
            {draft.segments.length} segmen memerlukan {requiredQuestionCount(draft.segments.length)} soal, termasuk soal penutup.
            {unit.learnerCount > 0 && ` ${unit.learnerCount} mahasiswa sudah mulai belajar di unit ini.`}
          </p>
          <button
            type="button"
            className="button-primary mt-4 w-full disabled:opacity-60"
            disabled={disabled || pending || !dirty}
            onClick={() => save(false)}
          >
            {pending ? "Menyimpan" : dirty ? "Simpan materi" : "Tidak ada perubahan"}
          </button>
          <FormNote state={state} />
        </aside>
      </div>

      <ReadingList readings={draft.readings} disabled={disabled} onChange={(readings) => patch({ readings })} />

      <ConfirmDialog
        open={impact !== null}
        onOpenChange={(open) => !open && setImpact(null)}
        title={`${impact?.noLongerReady.length ?? 0} mahasiswa akan kembali Belum Siap`}
        confirmLabel="Tetap simpan"
        pending={pending}
        onConfirm={() => save(true)}
      >
        <p>
          Bagian video yang sudah ditonton dan jawaban yang sudah masuk tetap tersimpan. Mereka hanya perlu menyelesaikan bagian
          yang baru
          {impact && impact.newQuestions > 0 ? `, termasuk ${impact.newQuestions} soal baru` : ""}.
        </p>
        {impact && impact.retiredQuestions > 0 && (
          <p>{impact.retiredQuestions} soal tidak dipakai lagi. Riwayat jawabannya tetap disimpan.</p>
        )}
        <p className="max-h-32 overflow-y-auto text-ink">{impact?.noLongerReady.join(", ")}</p>
      </ConfirmDialog>
    </div>
  );
}

function VideoFields({
  draft,
  patch,
  setDuration,
  disabled,
}: {
  draft: Draft;
  patch: (data: Partial<Draft>) => void;
  setDuration: (sec: number) => void;
  disabled: boolean;
}) {
  const [duration, setDurationText] = useState(formatClock(draft.durationSec));
  const parsed = parseClock(duration);
  const isValid = parsed !== null && parsed >= 30 && parsed <= 4 * 3600;
  const needsUrl = draft.source !== "CAPTION_BOARD";
  const badUrl = needsUrl && draft.url !== "" && !normalizeVideoUrl(draft.source, draft.url);
  return (
    <fieldset disabled={disabled} className="space-y-4">
      <legend className="sr-only">Unit dan sumber video</legend>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr_2fr_8rem]">
        <label className="block text-sm font-semibold">
          Judul unit
          <input
            value={draft.title}
            maxLength={200}
            onChange={(event) => patch({ title: event.target.value })}
            className="field mt-1 min-h-11 px-3 text-base font-normal"
          />
        </label>
        <label className="block text-sm font-semibold">
          Sumber video
          <select
            value={draft.source}
            onChange={(event) => patch({ source: event.target.value as VideoSource })}
            className="field mt-1 min-h-11 px-3 text-base font-normal"
          >
            {Object.entries(SOURCE_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Alamat video
          <input
            type="url"
            value={needsUrl ? draft.url : ""}
            disabled={!needsUrl}
            placeholder={needsUrl ? "https://" : "Tidak diperlukan"}
            maxLength={2000}
            aria-invalid={badUrl}
            aria-describedby="alamat-video"
            onChange={(event) => patch({ url: event.target.value })}
            className="field mt-1 min-h-11 px-3 text-base font-normal disabled:opacity-60"
          />
          <span id="alamat-video" className="mt-1 block font-medium text-amber empty:hidden">
            {badUrl &&
              {
                YOUTUBE: "Tautan YouTube tidak dikenali.",
                HLS: "Gunakan alamat https berakhiran .m3u8.",
                MP4: "Gunakan alamat https.",
                CAPTION_BOARD: "",
              }[draft.source]}
          </span>
        </label>
        <label className="block text-sm font-semibold">
          Panjang video
          <input
            value={duration}
            inputMode="numeric"
            aria-invalid={!isValid}
            aria-describedby="panjang-video"
            onChange={(event) => setDurationText(event.target.value)}
            onBlur={() => {
              if (isValid && parsed !== draft.durationSec) setDuration(parsed);
              setDurationText(formatClock(isValid ? parsed : draft.durationSec));
            }}
            className="field mt-1 min-h-11 px-3 text-base font-normal tabular-nums"
          />
          <span id="panjang-video" className="mt-1 block font-normal text-ink-soft">
            menit:detik
          </span>
        </label>
      </div>
      <details>
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Uraian unit dan tugas lapangan</summary>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-sm font-semibold">
            Uraian unit
            <textarea
              value={draft.description}
              rows={3}
              maxLength={1000}
              onChange={(event) => patch({ description: event.target.value })}
              className="field mt-1 px-3 py-2 text-base font-normal"
            />
          </label>
          <label className="block text-sm font-semibold">
            Tugas lapangan
            <textarea
              value={draft.fieldTask}
              rows={3}
              maxLength={1500}
              onChange={(event) => patch({ fieldTask: event.target.value })}
              className="field mt-1 px-3 py-2 text-base font-normal"
            />
          </label>
        </div>
      </details>
    </fieldset>
  );
}

function SegmentFields({
  index,
  segment,
  next,
  isLast,
  disabled,
  onChange,
  onSplit,
  onMerge,
}: {
  index: number;
  segment: SegmentDraft;
  next: SegmentDraft | undefined;
  isLast: boolean;
  disabled: boolean;
  onChange: (data: Partial<SegmentDraft>) => void;
  onSplit: (atSec: number) => void;
  onMerge: () => void;
}) {
  const middle = Math.round((segment.startSec + segment.endSec) / 2);
  const [cutText, setCutText] = useState<string | null>(null);
  const cut = cutText === null ? middle : parseClock(cutText);
  const canSplit = cut !== null && cut - segment.startSec >= MIN_SEGMENT_SEC && segment.endSec - cut >= MIN_SEGMENT_SEC;
  return (
    <fieldset disabled={disabled}>
      <legend className="text-xl font-bold tracking-tight">
        Segmen {index + 1}, {formatClock(segment.startSec)} sampai {formatClock(segment.endSec)}
      </legend>
      <div className="mt-4 flex flex-wrap items-end gap-3 border-y border-line py-4">
        <label className="block text-sm font-semibold">
          Potong di menit
          <input
            value={cutText ?? formatClock(middle)}
            onChange={(event) => setCutText(event.target.value)}
            inputMode="numeric"
            className="field mt-1 block min-h-12 w-24 px-3 text-base font-normal tabular-nums"
          />
        </label>
        <button
          type="button"
          className="button-secondary disabled:opacity-60"
          disabled={!canSplit}
          onClick={() => {
            onSplit(cut!);
            setCutText(null);
          }}
        >
          Bagi menjadi dua
        </button>
        <button type="button" className="button-secondary disabled:opacity-60" disabled={isLast} onClick={onMerge}>
          Gabung dengan berikutnya
        </button>
        <p className="basis-full text-sm text-ink-soft">
          {canSplit
            ? `Potongan pertama menyimpan soalnya.${next ? ` Bila digabung, soal segmen ${index + 1} yang dipakai.` : ""}`
            : `Setiap potongan sedikitnya ${MIN_SEGMENT_SEC} detik dan berada di dalam segmen ini.`}
        </p>
      </div>
      <label className="mt-5 block font-semibold">
        Judul segmen
        <input
          value={segment.title}
          maxLength={160}
          required
          onChange={(event) => onChange({ title: event.target.value })}
          className="field mt-1 font-normal"
        />
      </label>
      <h4 className="mt-6 font-bold">Soal di akhir segmen</h4>
      <QuestionFields
        name={`segmen-${index}`}
        question={segment.question}
        disabled={disabled}
        onChange={(question) => onChange({ question })}
      />
      <label className="mt-6 block font-semibold">
        Transkrip
        <textarea
          value={segment.transcript.join("\n")}
          onChange={(event) => onChange({ transcript: event.target.value.split("\n") })}
          rows={5}
          className="field mt-1 py-3 font-normal"
        />
        <span className="mt-1 block text-sm font-normal text-ink-soft">
          Satu kalimat per baris. Dipakai di papan teks dan Mode Hemat Kuota.
        </span>
      </label>
    </fieldset>
  );
}

function QuestionFields({
  name,
  question,
  disabled,
  onChange,
}: {
  name: string;
  question: QuestionDraft;
  disabled: boolean;
  onChange: (question: QuestionDraft) => void;
}) {
  const setOption = (index: number, data: Partial<QuestionDraft["options"][number]>) =>
    onChange({ ...question, options: question.options.map((option, i) => (i === index ? { ...option, ...data } : option)) });
  return (
    <fieldset disabled={disabled} className="mt-3">
      <label className="block text-sm font-semibold">
        Pertanyaan
        <textarea
          value={question.prompt}
          rows={2}
          maxLength={800}
          onChange={(event) => onChange({ ...question, prompt: event.target.value })}
          className="field mt-1 px-3 py-2 text-base font-normal"
        />
      </label>
      <ul className="mt-4 border-y border-line">
        {question.options.map((option, i) => (
          <li key={option.id ?? `baru-${i}`} className="grid gap-x-3 gap-y-2 border-t border-line py-3 first:border-0 md:grid-cols-[6.5rem_1fr_1.3fr_auto]">
            <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input
                type="radio"
                name={`kunci-${name}`}
                checked={option.isCorrect}
                onChange={() => onChange({ ...question, options: question.options.map((o, n) => ({ ...o, isCorrect: n === i })) })}
                className="size-5 accent-emerald"
              />
              {option.isCorrect ? "Kunci" : `Pilihan ${i + 1}`}
            </label>
            <input
              value={option.label}
              maxLength={400}
              placeholder="Teks pilihan"
              aria-label={`Teks pilihan ${i + 1}`}
              onChange={(event) => setOption(i, { label: event.target.value })}
              className="field min-h-11 px-3"
            />
            <textarea
              value={option.feedback}
              maxLength={800}
              rows={2}
              placeholder="Umpan balik tanpa membocorkan kunci"
              aria-label={`Umpan balik pilihan ${i + 1}`}
              onChange={(event) => setOption(i, { feedback: event.target.value })}
              className="field min-h-11 px-3 py-2"
            />
            <button
              type="button"
              disabled={question.options.length <= 2 || option.isCorrect}
              onClick={() => onChange({ ...question, options: question.options.filter((_, n) => n !== i) })}
              className="min-h-11 justify-self-start text-sm font-semibold underline underline-offset-4 disabled:text-ink-soft disabled:no-underline disabled:opacity-60"
            >
              Hapus<span className="sr-only"> pilihan {i + 1}</span>
            </button>
          </li>
        ))}
      </ul>
      {question.options.length < 6 && (
        <button
          type="button"
          className="mt-1 min-h-11 text-sm font-semibold underline underline-offset-4"
          onClick={() => onChange({ ...question, options: [...question.options, { id: null, label: "", isCorrect: false, feedback: "" }] })}
        >
          Tambah pilihan
        </button>
      )}
    </fieldset>
  );
}

function ReadingList({
  readings,
  disabled,
  onChange,
}: {
  readings: readonly ReadingDraft[];
  disabled: boolean;
  onChange: (readings: ReadingDraft[]) => void;
}) {
  const [preview, setPreview] = useState<number | null>(null);
  const set = (index: number, data: Partial<ReadingDraft>) =>
    onChange(readings.map((reading, i) => (i === index ? { ...reading, ...data } : reading)));
  return (
    <section aria-label="Bacaan" className="mt-10 border-t border-line pt-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">Bacaan</h2>
        <button
          type="button"
          disabled={disabled || readings.length >= 12}
          className="button-secondary disabled:opacity-60"
          onClick={() => onChange([...readings, { id: null, title: "", body: "", discussionQuestion: "", references: "" }])}
        >
          Tambah bacaan
        </button>
      </div>
      {readings.length === 0 && <p className="mt-3 text-ink-soft">Belum ada bacaan. Tambahkan sedikitnya satu.</p>}
      {readings.map((reading, i) => (
        <fieldset key={reading.id ?? `baru-${i}`} disabled={disabled} className="mt-5 grid gap-4 border-t border-line pt-5 first-of-type:border-0 lg:grid-cols-[1fr_20rem] lg:gap-x-10">
          <legend className="sr-only">Bacaan {i + 1}</legend>
          <div className="min-w-0">
            <label className="block text-sm font-semibold">
              Judul bacaan
              <input
                value={reading.title}
                maxLength={200}
                onChange={(event) => set(i, { title: event.target.value })}
                className="field mt-1 min-h-11 px-3 text-base font-normal"
              />
            </label>
            <div className="mt-4 flex items-end justify-between gap-3">
              <label htmlFor={`isi-bacaan-${i}`} className="text-sm font-semibold">
                Isi (Markdown)
              </label>
              <button
                type="button"
                aria-pressed={preview === i}
                onClick={() => setPreview(preview === i ? null : i)}
                className="min-h-11 text-sm font-semibold underline underline-offset-4"
              >
                {preview === i ? "Kembali menulis" : "Lihat hasil"}
              </button>
            </div>
            {preview === i ? (
              <div className="prose-dosen rounded-lg border border-line bg-surface p-4">
                <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN}>
                  {reading.body}
                </Markdown>
              </div>
            ) : (
              <textarea
                id={`isi-bacaan-${i}`}
                value={reading.body}
                rows={10}
                maxLength={30_000}
                onChange={(event) => set(i, { body: event.target.value })}
                className="field px-3 py-3"
              />
            )}
          </div>
          <div className="space-y-4">
            <label className="block text-sm font-semibold">
              Pertanyaan diskusi
              <textarea
                value={reading.discussionQuestion}
                rows={3}
                maxLength={600}
                onChange={(event) => set(i, { discussionQuestion: event.target.value })}
                className="field mt-1 px-3 py-2 text-base font-normal"
              />
            </label>
            <label className="block text-sm font-semibold">
              Rujukan
              <textarea
                value={reading.references}
                rows={2}
                maxLength={1500}
                onChange={(event) => set(i, { references: event.target.value })}
                className="field mt-1 px-3 py-2 text-base font-normal"
              />
            </label>
            <button
              type="button"
              className="min-h-11 text-sm font-semibold underline underline-offset-4"
              onClick={() => {
                setPreview(null);
                onChange(readings.filter((_, n) => n !== i));
              }}
            >
              Hapus bacaan ini
            </button>
          </div>
        </fieldset>
      ))}
    </section>
  );
}

const MARKDOWN = {
  p: (props: React.ComponentProps<"p">) => <p className="my-3 first:mt-0" {...strip(props)} />,
  ul: (props: React.ComponentProps<"ul">) => <ul className="my-3 list-disc space-y-1 pl-5" {...strip(props)} />,
  ol: (props: React.ComponentProps<"ol">) => <ol className="my-3 list-decimal space-y-1 pl-5" {...strip(props)} />,
  table: (props: React.ComponentProps<"table">) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full text-sm" {...strip(props)} />
    </div>
  ),
  th: (props: React.ComponentProps<"th">) => <th className="border-b border-control p-2 text-left align-bottom" {...strip(props)} />,
  td: (props: React.ComponentProps<"td">) => <td className="border-b border-line p-2 align-top" {...strip(props)} />,
};
/** Membuang simpul AST milik react-markdown sebelum menjadi atribut DOM. */
function strip<T extends object>(props: T): T {
  const { node, ...rest } = props as T & { node?: unknown };
  void node;
  return rest as T;
}
