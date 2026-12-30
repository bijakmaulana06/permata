"use client";

import { useRef, useState } from "react";
import { addTaskAction, reviewAction, revisionAction, setTaskAction, submitStageAction } from "@/app/mahasiswa/actions";
import type { TeamRoom, WorkView } from "@/server/student/team";
import { ConfirmDialog } from "./confirm-dialog";
import { ErrorText, Status } from "./ui";
import { useAction } from "./use-action";

export function TaskList({ work, members }: { work: WorkView; members: TeamRoom["team"]["members"] }) {
  const { run, isPending, error } = useAction();
  const [isAdding, setIsAdding] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const self = members.find((member) => member.isSelf)!;
  const groups = [
    // Bagian sendiri selalu paling atas.
    ...[self, ...members.filter((member) => !member.isSelf)].map((member) => ({
      key: member.id,
      name: member.isSelf ? "Bagian Anda" : member.name,
      duty: member.duty,
      tasks: work.tasks.filter((task) => task.assigneeId === member.id),
    })),
    {
      key: "bersama",
      name: "Dikerjakan bersama",
      duty: null,
      tasks: work.tasks.filter((task) => !members.some((member) => member.id === task.assigneeId)),
    },
  ].filter((group) => group.tasks.length > 0 || group.key === self.id);

  return (
    <div>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-2">
        {groups.map((group) => (
          <div key={group.key} className="border-t border-line pt-3">
            <h3 className="font-bold">{group.name}</h3>
            {group.duty && <p className="text-sm text-ink-soft">{group.duty}</p>}
            {group.tasks.length === 0 && <p className="mt-2 text-ink-soft">Belum ada tugas untuk Anda di tahap ini.</p>}
            <ul className="mt-1">
              {group.tasks.map((task) => {
                const canTick = work.isEditable && (task.assigneeId === null || task.assigneeId === self.id);
                return (
                  <li key={task.id}>
                    <label className={`flex min-h-11 items-start gap-3 py-2.5 ${canTick ? "cursor-pointer" : ""}`}>
                      <input
                        type="checkbox"
                        checked={task.isDone}
                        disabled={!canTick || isPending}
                        onChange={(event) => run(() => setTaskAction(task.id, event.target.checked))}
                        className="mt-0.5 size-5 shrink-0 accent-emerald"
                      />
                      <span className={task.isDone ? "text-ink-soft line-through decoration-line" : ""}>
                        {task.title}
                        {task.isDone && <span className="sr-only"> (selesai)</span>}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      {work.isEditable &&
        (isAdding ? (
          <form
            ref={form}
            className="mt-6 grid max-w-3xl items-end gap-4 sm:grid-cols-[1fr_14rem_auto]"
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              run(
                () => addTaskAction({ workId: work.id, title: data.get("title"), assigneeId: data.get("assigneeId") || null }),
                () => form.current?.reset(),
              );
            }}
          >
            <label className="grid gap-2 font-semibold">
              Tugas
              <input name="title" required minLength={3} maxLength={200} className="field font-normal" />
            </label>
            <label className="grid gap-2 font-semibold">
              Dikerjakan oleh
              <select name="assigneeId" defaultValue={self.id} className="field font-normal">
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.isSelf ? `${member.name} (Anda)` : member.name}
                  </option>
                ))}
                <option value="">Bersama</option>
              </select>
            </label>
            <button className="button-secondary" disabled={isPending}>
              {isPending ? "Menambah…" : "Tambah tugas"}
            </button>
          </form>
        ) : (
          <button className="button-secondary mt-5" onClick={() => setIsAdding(true)}>
            Tambah tugas tim
          </button>
        ))}
    </div>
  );
}

export function ReviewForm({ giving, isReadOnly }: { giving: NonNullable<TeamRoom["review"]["giving"]>; isReadOnly: boolean }) {
  const { run, isPending, error } = useAction();
  const [isEditing, setIsEditing] = useState(giving.own === null);
  if (!isEditing && giving.own) {
    return (
      <div>
        <Status tone="done">Telaah Anda terkirim</Status>
        <p className="mt-3">
          <span className="font-semibold">Pujian: </span>
          {giving.own.praise}
        </p>
        <p className="mt-2">
          <span className="font-semibold">Saran: </span>
          {giving.own.suggestion}
        </p>
        {!isReadOnly && (
          <button className="mt-1 min-h-11 font-semibold underline underline-offset-4" onClick={() => setIsEditing(true)}>
            Perbarui telaah
          </button>
        )}
      </div>
    );
  }
  if (isReadOnly) return <p className="text-ink-soft">Kelas sudah diarsipkan.</p>;
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        run(
          () => reviewAction({ pairId: giving.pairId, praise: form.get("praise"), suggestion: form.get("suggestion") }),
          () => setIsEditing(false),
        );
      }}
    >
      <label className="grid gap-2 font-semibold">
        Pujian
        <textarea name="praise" required minLength={10} maxLength={2000} rows={3} defaultValue={giving.own?.praise} className="field py-3 font-normal" />
      </label>
      <label className="grid gap-2 font-semibold">
        Saran spesifik
        <textarea name="suggestion" required minLength={10} maxLength={2000} rows={3} defaultValue={giving.own?.suggestion} className="field py-3 font-normal" />
      </label>
      <p className="text-sm text-ink-soft">{giving.teamName} melihat penulisnya sebagai &quot;Rekan Kelas&quot;. Dosen dapat melihat nama Anda.</p>
      <ErrorText>{error}</ErrorText>
      <button className="button-secondary justify-self-start" disabled={isPending}>
        {isPending ? "Mengirim…" : "Kirim telaah"}
      </button>
    </form>
  );
}

export function RevisionReply({ entry, isEditable }: { entry: WorkView["revisions"][number]; isEditable: boolean }) {
  const { run, isPending, error } = useAction();
  const [isEditing, setIsEditing] = useState(false);
  if (!isEditing) {
    return (
      <div>
        {entry.decision && (
          <p>
            <span className="font-semibold">{entry.decision}. </span>
            {entry.reason}
          </p>
        )}
        {(isEditable || !entry.decision) && (
          <button className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setIsEditing(true)}>
            {entry.decision ? "Ubah tanggapan" : "Tulis tanggapan tim"}
          </button>
        )}
      </div>
    );
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        run(
          () => revisionAction({ id: entry.id, decision: form.get("decision"), reason: form.get("reason") }),
          () => setIsEditing(false),
        );
      }}
    >
      <label className="grid gap-2 font-semibold">
        Keputusan tim
        <select name="decision" defaultValue={entry.decision ?? "Diterima"} className="field font-normal">
          {["Diterima", "Diterima sebagian", "Tidak diterima"].map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label className="grid gap-2 font-semibold">
        Alasan
        <textarea name="reason" required minLength={10} maxLength={1000} rows={3} defaultValue={entry.reason ?? ""} className="field py-3 font-normal" />
      </label>
      <ErrorText>{error}</ErrorText>
      <button className="button-secondary justify-self-start" disabled={isPending}>
        {isPending ? "Menyimpan…" : "Simpan tanggapan"}
      </button>
    </form>
  );
}

export function SubmitStage({ work, stageNumber }: { work: WorkView; stageNumber: number }) {
  const { run, isPending, error } = useAction();
  return (
    <div>
      {work.blockers.length > 0 ? (
        <>
          <p className="font-semibold">Belum dapat dikirim. {work.blockers.length} syarat belum lengkap:</p>
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {work.blockers.map((blocker) => (
              <li key={blocker.text} className="flex gap-3 py-3">
                <span aria-hidden="true" className="mt-1.5 h-3 w-2.5 shrink-0 -skew-x-12 rounded-[2px] border border-control" />
                <span>
                  {blocker.text}
                  {blocker.members.length > 0 && (
                    <>
                      : <span className="font-semibold">{blocker.members.join(", ")}</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="font-semibold text-emerald">Semua syarat lengkap. Tim dapat mengirim tahap ini.</p>
      )}
      <div className="mt-5">
        <ConfirmDialog
          trigger={
            <button className="button-primary disabled:bg-line disabled:text-ink-soft" disabled={work.blockers.length > 0 || isPending}>
              {isPending ? "Mengirim…" : "Kirim Tahap"}
            </button>
          }
          title={`Kirim tahap ${stageNumber} ke dosen?`}
          description="Produk, alasan, catatan AI, dan penilaian tim menjadi hanya baca. Dosen dapat membukanya kembali lewat permintaan perbaikan."
          confirmLabel="Kirim Tahap"
          onConfirm={() => run(() => submitStageAction(work.id))}
        />
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
