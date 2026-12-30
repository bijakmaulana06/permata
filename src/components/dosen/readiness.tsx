"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { markNotificationsRead, saveAgenda, saveOpeningPlan, sendReminder } from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import { OPENING_PLAN_MINUTES, type ReadinessRequirement } from "@/lib/pedagogy-rules";
import { buildWhatsAppMessage } from "@/lib/reminders";
import { wibClock } from "@/server/lecturer/format";
import type { StudentReadiness } from "@/server/lecturer/readiness-board";
import { ActionButton, CopyButton, useServerAction, useUnsavedWarning } from "./client";
import { Status, TableWrap, TD, TH } from "./ui";

export function MeetingPicker({
  base,
  current,
  meetings,
}: {
  base: string;
  current: number;
  meetings: readonly { number: number; title: string }[];
}) {
  const router = useRouter();
  return (
    <label className="block text-sm font-semibold">
      Pertemuan
      <select
        value={current}
        onChange={(event) => router.push(`${base}?pertemuan=${event.target.value}`)}
        className="field mt-1 block min-h-11 w-72 max-w-full px-3"
      >
        {meetings.map((meeting) => (
          <option key={meeting.number} value={meeting.number}>
            {meeting.number}. {meeting.title}
          </option>
        ))}
      </select>
    </label>
  );
}

const COLUMNS: { key: ReadinessRequirement; label: string }[] = [
  { key: "VIDEO", label: "Video" },
  { key: "QUIZ", label: "Kuis" },
  { key: "READING", label: "Bacaan" },
  { key: "FORUM", label: "Forum" },
];
type RosterFilter = "waiting" | "reinforce" | "ready";

export function Roster({ students }: { students: readonly StudentReadiness[] }) {
  const groups: Record<RosterFilter, StudentReadiness[]> = {
    waiting: students.filter((student) => !student.isReady),
    reinforce: students.filter((student) => student.isReady && student.reinforcement.length > 0),
    ready: students.filter((student) => student.isReady),
  };
  const [filter, setFilter] = useState<RosterFilter>(groups.waiting.length > 0 ? "waiting" : "ready");
  const rows = groups[filter];
  return (
    <div>
      <div role="group" aria-label="Saring mahasiswa" className="mb-3 flex flex-wrap gap-2">
        {(
          [
            ["waiting", "Belum Siap"],
            ["reinforce", "Perlu Penguatan"],
            ["ready", "Semua yang Siap"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
            className="min-h-11 rounded-lg border border-control bg-surface px-4 text-sm font-semibold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {label} <span className="tabular-nums">{groups[key].length}</span>
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="border-y border-line py-6 text-ink-soft">
          {filter === "waiting" ? "Semua mahasiswa sudah siap." : "Belum ada mahasiswa di kelompok ini."}
        </p>
      ) : (
        <>
          {/* Di layar sempit, setiap mahasiswa cukup satu baris nama dan satu baris kekurangannya. */}
          <ul className="border-y border-line sm:hidden">
            {rows.map((student) => (
              <li key={student.id} className="border-t border-line py-2.5 first:border-0">
                <p className="font-semibold">
                  {student.name} <span className="font-normal text-ink-soft">{student.teamName}</span>
                </p>
                <p className="text-sm text-ink-soft">
                  {student.isReady
                    ? student.reinforcement.length > 0
                      ? `Perlu Penguatan ${student.reinforcement.join(", ")}`
                      : "Siap"
                    : `Kurang: ${COLUMNS.filter((c) => student.missing.includes(c.key)).map((c) => c.label.toLowerCase()).join(", ")}`}
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block">
            <TableWrap label="Kesiapan setiap mahasiswa">
              <table className="w-full">
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Nama</th>
                    <th scope="col" className={TH}>Tim</th>
                    {filter === "waiting" ? (
                      COLUMNS.map((column) => (
                        <th key={column.key} scope="col" className={TH}>{column.label}</th>
                      ))
                    ) : (
                      <th scope="col" className={TH}>Status</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((student) => (
                    <tr key={student.id}>
                      <th scope="row" className={`${TD} text-left font-semibold`}>{student.name}</th>
                      <td className={`${TD} text-ink-soft`}>{student.teamName ?? "Belum ada"}</td>
                      {filter === "waiting" ? (
                        COLUMNS.map((column) => (
                          <td key={column.key} className={TD}>
                            {student.missing.includes(column.key) ? (
                              <Status tone="warn">Belum</Status>
                            ) : (
                              <span className="text-sm text-ink-soft">Selesai</span>
                            )}
                          </td>
                        ))
                      ) : (
                        <td className={TD}>
                          {student.reinforcement.length > 0 ? (
                            <Status tone="warn">Siap, Perlu Penguatan {student.reinforcement.join(", ")}</Status>
                          ) : (
                            <Status tone="done">Siap</Status>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </div>
        </>
      )}
    </div>
  );
}

export function ReminderPanel({
  classId,
  className,
  meeting,
  waiting,
  initialMessage,
  lastReminder,
  blockedReason,
  url,
  emailActive,
}: {
  classId: string;
  className: string;
  meeting: { id: string; number: number; title: string; startsAt: Date | null };
  waiting: readonly { name: string; missing: readonly ReadinessRequirement[] }[];
  initialMessage: string;
  lastReminder: string | null;
  blockedReason: string | null;
  url: string;
  emailActive: boolean;
}) {
  const [message, setMessage] = useState(initialMessage);
  const { state, pending, run } = useServerAction();
  const whatsApp = useMemo(
    () =>
      buildWhatsAppMessage({
        className,
        meetingNumber: meeting.number,
        meetingTitle: meeting.title,
        startsAt: meeting.startsAt,
        message,
        students: waiting,
        url,
      }),
    [className, meeting, message, waiting, url],
  );
  return (
    <aside aria-label="Pengingat" className="rounded-xl border border-line bg-surface p-5 lg:sticky lg:top-20">
      <h2 className="text-xl font-bold tracking-tight">
        {waiting.length > 0 ? `Ingatkan ${waiting.length} mahasiswa` : "Tidak ada yang perlu diingatkan"}
      </h2>
      <label className="mt-4 block text-sm font-semibold">
        Isi pesan
        <textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={5}
          minLength={10}
          maxLength={1000}
          className="field mt-1 py-3 text-base font-normal"
        />
      </label>
      <button
        type="button"
        className="button-primary mt-4 w-full disabled:opacity-60"
        disabled={pending || waiting.length === 0 || blockedReason !== null || message.trim().length < 10}
        onClick={() => run(() => sendReminder(classId, { meetingId: meeting.id, message }))}
      >
        {pending ? "Mengirim" : "Kirim Pengingat"}
      </button>
      <FormNote state={state} />
      <p className="mt-2 text-sm text-ink-soft">
        {blockedReason ??
          (emailActive
            ? "Dikirim lewat email dan notifikasi. Mahasiswa yang mematikan pengingat hanya menerima notifikasi."
            : "Dikirim sebagai notifikasi di aplikasi. Email tidak aktif untuk kelas ini.")}
      </p>
      {lastReminder && <p className="mt-2 text-sm text-ink-soft">{lastReminder}</p>}
      <div className="mt-4 border-t border-line pt-4">
        <CopyButton text={whatsApp} className="button-secondary w-full py-2 text-center">
          Salin Daftar Belum Siap &amp; Pesan WhatsApp
        </CopyButton>
      </div>
    </aside>
  );
}

export interface PlanItem {
  kind: "QUESTION" | "FORUM";
  id: string;
  text: string;
  minutes: number;
}
interface QuestionRow {
  questionId: string;
  prompt: string;
  place: string;
  answered: number;
  failedAllAttempts: number;
  wrongFirstAttempt: number;
  recommended: boolean;
}

export function OpeningPlanner({
  classId,
  meetingId,
  questions,
  forumPosts,
  plan,
  disabled,
}: {
  classId: string;
  meetingId: string;
  questions: readonly QuestionRow[];
  forumPosts: readonly { id: string; body: string; author: string }[];
  plan: readonly PlanItem[];
  disabled: boolean;
}) {
  const [items, setItems] = useState<PlanItem[]>([...plan]);
  const [dirty, setDirty] = useState(false);
  const { state, setState, pending, run } = useServerAction();
  useUnsavedWarning(dirty);
  const total = items.reduce((sum, item) => sum + item.minutes, 0);
  const left = OPENING_PLAN_MINUTES - total;

  function change(next: PlanItem[]) {
    setItems(next);
    setDirty(true);
    setState({});
  }
  const has = (kind: PlanItem["kind"], id: string) => items.some((item) => item.kind === kind && item.id === id);
  function toggle(kind: PlanItem["kind"], id: string, text: string) {
    if (has(kind, id)) change(items.filter((item) => item.kind !== kind || item.id !== id));
    else change([...items, { kind, id, text, minutes: Math.min(5, Math.max(1, left)) }]);
  }
  const recommended = questions.filter((question) => question.recommended);

  const row = (kind: PlanItem["kind"], id: string, text: string, info: string, mark?: string) => (
    <li key={id} className="border-t border-line first:border-0">
      <label className="grid min-h-12 cursor-pointer grid-cols-[1.25rem_1fr] gap-x-3 py-2.5">
        <input
          type="checkbox"
          checked={has(kind, id)}
          disabled={disabled || (!has(kind, id) && left <= 0)}
          onChange={() => toggle(kind, id, text)}
          className="mt-1 size-5 accent-emerald"
        />
        <span>
          <span className="font-medium">{text}</span>
          <span className="block text-sm text-ink-soft">
            {mark && <span className="font-semibold text-amber">{mark}. </span>}
            {info}
          </span>
        </span>
      </label>
    </li>
  );

  return (
    <div className="grid gap-x-10 gap-y-8 lg:grid-cols-[1fr_24rem]">
      <div className="space-y-6">
        <div>
          <h3 className="font-bold">Hasil kuis per segmen</h3>
          {questions.length === 0 ? (
            <p className="mt-2 text-ink-soft">Pertemuan ini belum memiliki soal.</p>
          ) : (
            <ul className="mt-1 border-y border-line">
              {questions.map((question) =>
                row(
                  "QUESTION",
                  question.questionId,
                  question.prompt || "Soal belum ditulis",
                  question.answered === 0
                    ? `${question.place}. Belum ada jawaban.`
                    : `${question.place}. ${question.answered - question.wrongFirstAttempt} dari ${question.answered} benar pada percobaan pertama${question.failedAllAttempts > 0 ? `, ${question.failedAllAttempts} gagal tiga kali` : ""}.`,
                  question.recommended ? "Disarankan" : undefined,
                ),
              )}
            </ul>
          )}
        </div>
        <div>
          <h3 className="font-bold">Pertanyaan forum</h3>
          {forumPosts.length === 0 ? (
            <p className="mt-2 text-ink-soft">Belum ada pertanyaan dari mahasiswa.</p>
          ) : (
            <ul className="mt-1 max-h-96 overflow-y-auto border-y border-line pr-1">
              {forumPosts.map((post) => row("FORUM", post.id, post.body, post.author))}
            </ul>
          )}
        </div>
      </div>
      <div className="lg:sticky lg:top-20 lg:self-start">
        <h3 className="font-bold">Rencana pembuka</h3>
        <div aria-hidden className="mt-3 flex h-3 gap-0.5 overflow-hidden rounded-full bg-line">
          {items.map((item) => (
            <span
              key={item.id}
              className={left < 0 ? "bg-amber" : "bg-emerald"}
              style={{ width: `${(item.minutes / Math.max(total, OPENING_PLAN_MINUTES)) * 100}%` }}
            />
          ))}
        </div>
        <p role="status" className={`mt-1 text-sm font-semibold tabular-nums ${left < 0 ? "text-amber" : ""}`}>
          {total} dari {OPENING_PLAN_MINUTES} menit
          {left < 0 && `. Kurangi ${-left} menit.`}
        </p>
        {items.length === 0 ? (
          <div className="mt-3">
            <p className="text-ink-soft">Pilih soal atau pertanyaan yang akan dibahas.</p>
            {recommended.length > 0 && !disabled && (
              <button
                type="button"
                className="button-secondary mt-3"
                onClick={() =>
                  change(
                    recommended.map((question) => ({
                      kind: "QUESTION",
                      id: question.questionId,
                      text: question.prompt,
                      minutes: Math.floor(OPENING_PLAN_MINUTES / recommended.length),
                    })),
                  )
                }
              >
                Pakai {recommended.length} soal yang disarankan
              </button>
            )}
          </div>
        ) : (
          <ol className="mt-3 border-y border-line">
            {items.map((item, i) => (
              <li key={item.id} className="flex items-start gap-3 border-t border-line py-3 first:border-0">
                <span className="min-w-0 flex-1 text-sm font-medium">{item.text}</span>
                <label className="flex items-center gap-1.5 text-sm">
                  <input
                    type="number"
                    min={1}
                    max={OPENING_PLAN_MINUTES}
                    value={item.minutes}
                    disabled={disabled}
                    onChange={(event) => {
                      const minutes = Math.min(OPENING_PLAN_MINUTES, Math.max(1, Math.round(Number(event.target.value)) || 1));
                      change(items.map((other, n) => (n === i ? { ...other, minutes } : other)));
                    }}
                    className="field min-h-11 w-16 px-2 text-center tabular-nums"
                    aria-label={`Menit untuk: ${item.text}`}
                  />
                  mnt
                </label>
              </li>
            ))}
          </ol>
        )}
        <button
          type="button"
          className="button-secondary mt-4 disabled:opacity-60"
          disabled={disabled || pending || !dirty || left < 0}
          onClick={() =>
            run(
              () => saveOpeningPlan(classId, { meetingId, items: items.map(({ kind, id, minutes }) => ({ kind, id, minutes })) }),
              () => setDirty(false),
            )
          }
        >
          {pending ? "Menyimpan" : "Simpan rencana pembuka"}
        </button>
        <FormNote state={state} />
      </div>
    </div>
  );
}

interface AgendaRow {
  key: number;
  title: string;
  description: string;
  minutes: number;
}

export function AgendaEditor({
  classId,
  meeting,
  agenda,
  disabled,
}: {
  classId: string;
  meeting: { id: string; startsAt: Date | null; durationMin: number };
  agenda: readonly Omit<AgendaRow, "key">[];
  disabled: boolean;
}) {
  const [rows, setRows] = useState<AgendaRow[]>(() => agenda.map((item, key) => ({ ...item, key })));
  const [editing, setEditing] = useState(false);
  const { state, setState, pending, run } = useServerAction();
  useUnsavedWarning(editing);
  const total = rows.reduce((sum, row) => sum + row.minutes, 0);
  const gap = meeting.durationMin - total;
  const startOf = (index: number) => {
    const before = rows.slice(0, index).reduce((sum, row) => sum + row.minutes, 0);
    return meeting.startsAt ? wibClock(new Date(meeting.startsAt.getTime() + before * 60_000)) : `Menit ${before}`;
  };
  const patch = (index: number, data: Partial<AgendaRow>) =>
    setRows(rows.map((row, i) => (i === index ? { ...row, ...data } : row)));
  function swap(index: number) {
    setRows(rows.map((row, i) => (i === index ? rows[index - 1] : i === index - 1 ? rows[index] : row)));
  }

  return (
    <div>
      <ol className="border-y border-line">
        {rows.map((row, i) => (
          <li key={row.key} className="grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-2 border-t border-line py-3 first:border-0 sm:grid-cols-[5rem_1fr_auto]">
            <span className="pt-0.5 font-semibold tabular-nums">{startOf(i)}</span>
            {editing ? (
              <>
                <div className="space-y-2">
                  <input
                    aria-label={`Judul kegiatan ${i + 1}`}
                    value={row.title}
                    maxLength={120}
                    onChange={(event) => patch(i, { title: event.target.value })}
                    className="field min-h-11 px-3 font-semibold"
                  />
                  <textarea
                    aria-label={`Uraian kegiatan ${i + 1}`}
                    value={row.description}
                    maxLength={400}
                    rows={2}
                    onChange={(event) => patch(i, { description: event.target.value })}
                    className="field px-3 py-2"
                  />
                </div>
                <div className="col-start-2 flex flex-wrap items-center gap-x-4 sm:col-start-3 sm:flex-col sm:items-end">
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="number"
                      min={1}
                      max={300}
                      value={row.minutes}
                      onChange={(event) => patch(i, { minutes: Math.max(1, Math.round(Number(event.target.value)) || 1) })}
                      className="field min-h-11 w-20 px-2 text-center tabular-nums"
                      aria-label={`Menit kegiatan ${i + 1}`}
                    />
                    menit
                  </label>
                  <span className="flex gap-4 text-sm font-semibold">
                    {i > 0 && (
                      <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => swap(i)}>
                        Naikkan
                      </button>
                    )}
                    {rows.length > 1 && (
                      <button
                        type="button"
                        className="min-h-11 underline underline-offset-4"
                        onClick={() => setRows(rows.filter((_, n) => n !== i))}
                      >
                        Hapus
                      </button>
                    )}
                  </span>
                </div>
              </>
            ) : (
              <>
                <div>
                  <p className="font-semibold">{row.title}</p>
                  <p className="text-ink-soft">{row.description}</p>
                </div>
                <span className="col-start-2 text-sm font-semibold tabular-nums sm:col-start-3 sm:text-base">{row.minutes} menit</span>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {editing ? (
          <>
            <button
              type="button"
              className="button-secondary"
              disabled={rows.length >= 12}
              onClick={() =>
                setRows([
                  ...rows,
                  { key: Math.max(...rows.map((row) => row.key)) + 1, title: "", description: "", minutes: Math.max(5, gap) },
                ])
              }
            >
              Tambah kegiatan
            </button>
            <button
              type="button"
              className="button-secondary disabled:opacity-60"
              disabled={pending || gap !== 0 || rows.some((row) => !row.title.trim())}
              onClick={() =>
                run(
                  () =>
                    saveAgenda(classId, {
                      meetingId: meeting.id,
                      items: rows.map(({ title, description, minutes }) => ({ title, description, minutes })),
                    }),
                  () => setEditing(false),
                )
              }
            >
              {pending ? "Menyimpan" : "Simpan alur"}
            </button>
            <button
              type="button"
              className="min-h-11 px-2 font-semibold underline underline-offset-4"
              onClick={() => {
                setRows(agenda.map((item, key) => ({ ...item, key })));
                setEditing(false);
                setState({});
              }}
            >
              Batal
            </button>
            <p role="status" className={`text-sm font-semibold tabular-nums ${gap === 0 ? "text-emerald" : "text-amber"}`}>
              {total} dari {meeting.durationMin} menit
              {gap > 0 && `. Tambah ${gap} menit.`}
              {gap < 0 && `. Kurangi ${-gap} menit.`}
            </p>
          </>
        ) : (
          !disabled && (
            <button type="button" className="button-secondary" onClick={() => setEditing(true)}>
              Ubah alur
            </button>
          )
        )}
      </div>
      <FormNote state={state} />
    </div>
  );
}

export function NotificationList({ items }: { items: readonly { id: string; title: string; body: string }[] }) {
  if (items.length === 0) return null;
  return (
    <details className="mb-8 border-y border-line">
      <summary className="min-h-12 cursor-pointer py-3 font-semibold">{items.length} pemberitahuan belum dibaca</summary>
      <ul>
        {items.map((item) => (
          <li key={item.id} className="border-t border-line py-3">
            <p className="font-semibold">{item.title}</p>
            <p className="text-ink-soft">{item.body}</p>
          </li>
        ))}
      </ul>
      <div className="border-t border-line py-3">
        <ActionButton action={markNotificationsRead}>Tandai semua dibaca</ActionButton>
      </div>
    </details>
  );
}
