"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveMeeting, setRelease } from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import { formatWibShort, toWibInput } from "@/server/lecturer/format";
import { ConfirmDialog, useServerAction } from "./client";
import { Status } from "./ui";

export function JumpSelect({
  label,
  value,
  options,
}: {
  label: string;
  value: string;
  options: readonly { href: string; label: string }[];
}) {
  const router = useRouter();
  return (
    <label className="block text-sm font-semibold">
      {label}
      <select value={value} onChange={(event) => router.push(event.target.value)} className="field mt-1 block min-h-11 w-72 max-w-full px-3">
        {options.map((option) => (
          <option key={option.href} value={option.href}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ReleasePanel({
  classId,
  meeting,
  issues,
  now,
  disabled,
}: {
  classId: string;
  meeting: { id: string; number: number; opensAt: Date | null; startsAt: Date | null };
  issues: readonly string[];
  now: Date;
  disabled: boolean;
}) {
  const [custom, setCustom] = useState(toWibInput(meeting.opensAt));
  const [choice, setChoice] = useState<"DAYS_7" | "DAYS_5" | "NOW" | "CUSTOM">("DAYS_7");
  const [closing, setClosing] = useState(false);
  const { state, pending, run } = useServerAction();
  const isOpen = meeting.opensAt !== null && meeting.opensAt <= now;
  const send = (opens: Parameters<typeof setRelease>[1]["opens"], done?: () => void) =>
    run(() => setRelease(classId, { meetingId: meeting.id, opens }), done);
  return (
    <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
      <div>
        <Status tone={isOpen ? "done" : meeting.opensAt ? "active" : "idle"}>
          {isOpen
            ? `Terbuka sejak ${formatWibShort(meeting.opensAt!)}`
            : meeting.opensAt
              ? `Akan dibuka ${formatWibShort(meeting.opensAt)}`
              : "Belum dibagikan"}
        </Status>
        {issues.length > 0 && (
          <div className="mt-3 border-l-4 border-amber pl-4">
            <p className="font-semibold">Belum dapat dibagikan</p>
            <ul className="text-sm text-ink-soft">
              {issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          </div>
        )}
        {meeting.opensAt && !disabled && (
          <button type="button" className="mt-2 block min-h-11 font-semibold underline underline-offset-4" onClick={() => setClosing(true)}>
            {isOpen ? "Tarik materi" : "Batalkan jadwal rilis"}
          </button>
        )}
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          send(choice === "CUSTOM" ? custom : choice);
        }}
      >
        <label className="block text-sm font-semibold">
          Dibuka untuk mahasiswa
          <select
            value={choice}
            disabled={disabled}
            onChange={(event) => setChoice(event.target.value as typeof choice)}
            className="field mt-1 text-base font-normal"
          >
            <option value="DAYS_7">Satu minggu sebelum kelas</option>
            <option value="DAYS_5">Lima hari sebelum kelas</option>
            <option value="NOW">Sekarang</option>
            <option value="CUSTOM">Waktu lain</option>
          </select>
        </label>
        {choice === "CUSTOM" && (
          <label className="mt-3 block text-sm font-semibold">
            Waktu buka (WIB)
            <input
              type="datetime-local"
              required
              value={custom}
              onChange={(event) => setCustom(event.target.value)}
              className="field mt-1 text-base font-normal"
            />
          </label>
        )}
        <button className="button-secondary mt-4 disabled:opacity-60" disabled={disabled || pending || issues.length > 0}>
          {pending ? "Memproses" : "Bagikan ke kelas"}
        </button>
        <FormNote state={state} />
      </form>
      <ConfirmDialog
        open={closing}
        onOpenChange={setClosing}
        title={isOpen ? "Tarik materi dari mahasiswa?" : "Batalkan jadwal rilis?"}
        confirmLabel={isOpen ? "Tarik materi" : "Batalkan jadwal"}
        pending={pending}
        onConfirm={() => send("CLOSE", () => setClosing(false))}
      >
        <p>
          Mahasiswa tidak dapat membuka materi pertemuan {meeting.number} sampai Anda membagikannya lagi. Kemajuan mereka tetap
          tersimpan.
        </p>
      </ConfirmDialog>
    </div>
  );
}

export function MeetingForm({
  classId,
  meeting,
  units,
  disabled,
}: {
  classId: string;
  meeting: { id: string; title: string; shortTitle: string; objective: string; output: string; note: string | null };
  /** `use` kosong berarti unit tidak ditautkan ke pertemuan ini. */
  units: readonly { id: string; number: number; title: string; use: "" | "REQUIRED" | "REVIEW" }[];
  disabled: boolean;
}) {
  const [uses, setUses] = useState(() => units.map((unit) => unit.use));
  const { state, pending, run } = useServerAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const text = (name: string) => String(form.get(name) ?? "");
        run(() =>
          saveMeeting(classId, {
            meetingId: meeting.id,
            title: text("title"),
            shortTitle: text("shortTitle"),
            objective: text("objective"),
            output: text("output"),
            note: text("note"),
            units: units.flatMap((unit, i) => (uses[i] ? [{ unitId: unit.id, isRequired: uses[i] === "REQUIRED" }] : [])),
          }),
        );
      }}
    >
      <fieldset disabled={disabled} className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
        <legend className="sr-only">Data pertemuan</legend>
        <div className="space-y-4">
          {(
            [
              ["title", "Judul pertemuan", 200],
              ["shortTitle", "Judul singkat", 80],
              ["output", "Luaran", 200],
            ] as const
          ).map(([name, label, max]) => (
            <label key={name} className="block text-sm font-semibold">
              {label}
              <input
                name={name}
                defaultValue={meeting[name]}
                maxLength={max}
                required={name !== "output"}
                className="field mt-1 min-h-11 px-3 text-base font-normal"
              />
            </label>
          ))}
          <label className="block text-sm font-semibold">
            Tujuan
            <textarea name="objective" required defaultValue={meeting.objective} maxLength={600} rows={3} className="field mt-1 px-3 py-2 text-base font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            Catatan
            <textarea name="note" defaultValue={meeting.note ?? ""} maxLength={600} rows={2} className="field mt-1 px-3 py-2 text-base font-normal" />
          </label>
        </div>
        <div>
          <h3 className="text-sm font-semibold">Unit yang dipakai</h3>
          <p className="text-sm text-ink-soft">Hanya unit wajib yang dihitung dalam status Siap.</p>
          <ul className="mt-2 border-y border-line">
            {units.map((unit, i) => (
              <li key={unit.id} className="grid grid-cols-[1fr_9rem] items-center gap-3 border-t border-line py-1.5 first:border-0">
                <span className="text-sm">
                  <strong>Unit {unit.number}</strong> {unit.title}
                </span>
                <select
                  aria-label={`Pemakaian Unit ${unit.number}`}
                  value={uses[i]}
                  onChange={(event) => setUses(uses.map((use, n) => (n === i ? (event.target.value as typeof use) : use)))}
                  className="field min-h-11 px-2 text-sm"
                >
                  <option value="">Tidak dipakai</option>
                  <option value="REQUIRED">Wajib</option>
                  <option value="REVIEW">Ulasan</option>
                </select>
              </li>
            ))}
          </ul>
        </div>
      </fieldset>
      <button className="button-secondary mt-5 disabled:opacity-60" disabled={disabled || pending}>
        {pending ? "Menyimpan" : "Simpan data pertemuan"}
      </button>
      <FormNote state={state} />
    </form>
  );
}
