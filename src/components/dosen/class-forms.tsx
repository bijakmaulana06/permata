"use client";

import { useActionState, useState } from "react";
import {
  cancelClassInvite,
  createClass,
  inviteStudents,
  renewJoinCode,
  resendClassInvite,
  saveDeadlines,
  saveSchedule,
  setArchived,
  updateClass,
} from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import { addDaysToWibInput } from "@/server/lecturer/format";
import { ActionButton, ConfirmDialog, CopyButton, useServerAction, useUnsavedWarning } from "./client";

function DetailFields({ defaults }: { defaults?: { name: string; courseName: string; semester: string } }) {
  return (
    <>
      <label className="block font-semibold">
        Nama kelas
        <input name="name" required maxLength={120} defaultValue={defaults?.name} className="field mt-1 font-normal" />
      </label>
      <label className="block font-semibold">
        Mata kuliah
        <input name="courseName" required maxLength={160} defaultValue={defaults?.courseName} className="field mt-1 font-normal" />
      </label>
      <label className="block font-semibold">
        Semester
        <input name="semester" required maxLength={80} defaultValue={defaults?.semester} className="field mt-1 font-normal" />
        <span className="mt-1 block text-sm font-normal text-ink-soft">Contoh: Genap 2026/2027</span>
      </label>
    </>
  );
}

export function CreateClassForm() {
  const [state, action, pending] = useActionState(createClass, {});
  return (
    <form action={action} className="max-w-xl space-y-5">
      <DetailFields />
      <label className="block font-semibold">
        Pertemuan pertama (WIB)
        <input type="datetime-local" name="firstMeeting" required className="field mt-1 font-normal" />
      </label>
      <button className="button-primary disabled:opacity-60" disabled={pending}>
        {pending ? "Menyiapkan 16 pertemuan" : "Buat kelas"}
      </button>
      <FormNote state={state} />
    </form>
  );
}

export function ClassDetailsForm({
  classId,
  defaults,
}: {
  classId: string;
  defaults: { name: string; courseName: string; semester: string };
}) {
  const { state, pending, run } = useServerAction();
  return (
    <form
      className="max-w-xl space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const text = (name: string) => String(form.get(name) ?? "");
        run(() => updateClass(classId, { name: text("name"), courseName: text("courseName"), semester: text("semester") }));
      }}
    >
      <DetailFields defaults={defaults} />
      <button className="button-secondary disabled:opacity-60" disabled={pending}>
        Simpan data kelas
      </button>
      <FormNote state={state} />
    </form>
  );
}

export function JoinCodePanel({ classId, code, locked }: { classId: string; code: string; locked: boolean }) {
  const [asking, setAsking] = useState(false);
  const { state, pending, run } = useServerAction();
  return (
    <div>
      <p className="text-4xl font-bold tracking-wide tabular-nums">{code}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <CopyButton text={code}>Salin kode</CopyButton>
        {!locked && (
          <button type="button" className="button-secondary" onClick={() => setAsking(true)}>
            Ganti kode
          </button>
        )}
      </div>
      <FormNote state={state} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Ganti kode kelas?"
        confirmLabel="Ganti kode"
        pending={pending}
        onConfirm={() => run(() => renewJoinCode(classId), () => setAsking(false))}
      >
        <p>Kode {code} langsung tidak berlaku. Mahasiswa yang sudah bergabung tidak terpengaruh.</p>
      </ConfirmDialog>
    </div>
  );
}

export function InviteStudents({
  classId,
  invites,
  canMail,
}: {
  classId: string;
  invites: readonly { id: string; email: string; accepted: boolean }[];
  canMail: boolean;
}) {
  const [list, setList] = useState("");
  const { state, pending, run } = useServerAction();
  const waiting = invites.filter((invite) => !invite.accepted);
  return (
    <div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(() => inviteStudents(classId, list), () => setList(""));
        }}
      >
        <label className="block font-semibold">
          Daftar email mahasiswa
          <textarea
            value={list}
            onChange={(event) => setList(event.target.value)}
            rows={4}
            required
            className="field mt-1 py-3 font-normal"
          />
        </label>
        <p className="mt-1 text-sm text-ink-soft">
          Tempel dari spreadsheet, satu baris atau dipisah koma, paling banyak 200 sekaligus.
          {!canMail && " Email otomatis belum aktif di server ini, jadi bagikan kode kelas kepada mereka."}
        </p>
        <button className="button-secondary mt-3 disabled:opacity-60" disabled={pending}>
          {pending ? "Mengundang" : "Undang mahasiswa"}
        </button>
        <FormNote state={state} />
      </form>
      {invites.length > 0 && (
        <details className="mt-5" open={waiting.length > 0 && waiting.length <= 8}>
          <summary className="min-h-11 cursor-pointer py-2 font-semibold">
            {waiting.length} undangan menunggu, {invites.length - waiting.length} diterima
          </summary>
          <ul className="max-h-80 overflow-y-auto border-y border-line">
            {waiting.map((invite) => (
              <li key={invite.id} className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line py-1 first:border-0">
                <span className="min-w-0 break-all">{invite.email}</span>
                <span className="flex gap-4">
                  {canMail && (
                    <ActionButton
                      className="min-h-11 text-sm font-semibold underline underline-offset-4"
                      action={() => resendClassInvite(classId, invite.email)}
                    >
                      Kirim ulang
                    </ActionButton>
                  )}
                  <ActionButton
                    className="min-h-11 text-sm font-semibold underline underline-offset-4"
                    action={() => cancelClassInvite(classId, invite.id)}
                  >
                    Batalkan
                  </ActionButton>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function ScheduleForm({
  classId,
  meetings,
}: {
  classId: string;
  meetings: readonly { id: string; number: number; title: string; startsAt: string }[];
}) {
  const [rows, setRows] = useState(() => meetings.map((meeting) => meeting.startsAt));
  const dirty = rows.some((value, i) => value !== meetings[i].startsAt);
  const { state, pending, run } = useServerAction();
  useUnsavedWarning(dirty);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveSchedule(classId, { meetings: meetings.map(({ id }, i) => ({ id, startsAt: rows[i] })) }));
      }}
    >
      <ol className="border-y border-line">
        {meetings.map((meeting, i) => (
          <li
            key={meeting.id}
            className="grid items-center gap-x-4 gap-y-1 border-t border-line py-2 first:border-0 sm:grid-cols-[1fr_14rem_auto]"
          >
            <label htmlFor={`jadwal-${meeting.id}`}>
              <span className="font-semibold">Pertemuan {meeting.number}</span>{" "}
              <span className="text-ink-soft">{meeting.title}</span>
            </label>
            <input
              id={`jadwal-${meeting.id}`}
              type="datetime-local"
              value={rows[i]}
              onChange={(event) => setRows(rows.map((value, n) => (n === i ? event.target.value : value)))}
              className="field min-h-11 px-3"
            />
            <button
              type="button"
              className="min-h-11 justify-self-start text-sm font-semibold underline underline-offset-4"
              onClick={() => setRows(rows.map((value, n) => (n >= i ? addDaysToWibInput(value, 7) : value)))}
            >
              Mundurkan seminggu<span className="sr-only"> mulai pertemuan {meeting.number}</span>
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-ink-soft">
        &quot;Mundurkan seminggu&quot; menggeser pertemuan itu dan semua sesudahnya. Jadwal rilis materi yang belum lewat ikut bergeser.
      </p>
      <button className="button-secondary mt-4 disabled:opacity-60" disabled={pending || !dirty}>
        Simpan tanggal
      </button>
      <FormNote state={state} />
    </form>
  );
}

export function DeadlineForm({
  classId,
  stages,
}: {
  classId: string;
  stages: readonly { id: string; number: number; name: string; dueAt: string }[];
}) {
  const [rows, setRows] = useState(() => stages.map((stage) => stage.dueAt));
  const { state, pending, run } = useServerAction();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveDeadlines(classId, { stages: stages.map(({ id }, i) => ({ id, assessmentDueAt: rows[i] })) }));
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {stages.map((stage, i) => (
          <label key={stage.id} className="block font-semibold">
            Tahap {stage.number}, {stage.name}
            <input
              type="datetime-local"
              value={rows[i]}
              onChange={(event) => setRows(rows.map((value, n) => (n === i ? event.target.value : value)))}
              className="field mt-1 min-h-11 px-3 font-normal"
            />
          </label>
        ))}
      </div>
      <button className="button-secondary mt-4 disabled:opacity-60" disabled={pending}>
        Simpan tenggat
      </button>
      <FormNote state={state} />
    </form>
  );
}

export function ArchivePanel({ classId, archived }: { classId: string; archived: boolean }) {
  const [asking, setAsking] = useState(false);
  const { state, pending, run } = useServerAction();
  if (archived) return <ActionButton action={() => setArchived(classId, false)}>Aktifkan kembali</ActionButton>;
  return (
    <>
      <button type="button" className="button-secondary" onClick={() => setAsking(true)}>
        Arsipkan kelas
      </button>
      <FormNote state={state} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Arsipkan kelas ini?"
        confirmLabel="Arsipkan"
        pending={pending}
        onConfirm={() => run(() => setArchived(classId, true), () => setAsking(false))}
      >
        <p>Seluruh isi kelas menjadi baca-saja dan pengingat berhenti. Anda dapat mengaktifkannya kembali kapan saja.</p>
      </ConfirmDialog>
    </>
  );
}
