"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { joinClassAction, saveNameAction, setReminderAction, switchClassAction } from "@/app/mahasiswa/actions";
import { REMINDER_LABEL, type ReminderChoice } from "@/lib/reminders";
import { ErrorText } from "./ui";
import { useAction } from "./use-action";

export function NameForm() {
  const { run, isPending, error } = useAction();
  return (
    <form
      className="grid max-w-md gap-4"
      action={(form) => run(() => saveNameAction({ name: form.get("name") }))}
    >
      <label className="grid gap-2 font-semibold">
        Nama lengkap
        <input name="name" required minLength={3} maxLength={80} autoComplete="name" className="field font-normal" />
      </label>
      <ErrorText>{error}</ErrorText>
      <button className="button-primary justify-self-start" disabled={isPending}>
        {isPending ? "Menyimpan…" : "Simpan nama"}
      </button>
    </form>
  );
}

export function JoinForm({ isSecondary = false }: { isSecondary?: boolean }) {
  const router = useRouter();
  const { run, isPending, error } = useAction();
  return (
    <form
      className="grid max-w-md gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        run(
          () => joinClassAction({ code: form.get("code"), studentNumber: form.get("studentNumber") }),
          () => router.push("/mahasiswa"),
        );
      }}
    >
      <label className="grid gap-2 font-semibold">
        Kode kelas
        <input
          name="code"
          required
          minLength={4}
          maxLength={20}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          className="field text-lg font-semibold tracking-widest uppercase"
        />
      </label>
      <label className="grid gap-2 font-semibold">
        NIM (boleh dikosongkan)
        <input name="studentNumber" maxLength={40} autoComplete="off" className="field font-normal" />
      </label>
      <ErrorText>{error}</ErrorText>
      <button className={`${isSecondary ? "button-secondary" : "button-primary"} justify-self-start`} disabled={isPending}>
        {isPending ? "Memeriksa kode…" : "Gabung kelas"}
      </button>
    </form>
  );
}

export function ClassSwitcher({ classes, activeId }: { classes: readonly { id: string; name: string; isArchived: boolean }[]; activeId: string }) {
  const { run, isPending, error } = useAction();
  return (
    <div>
      <label className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm font-semibold">
        Kelas yang dibuka
        <select
          className="field w-auto max-w-full font-normal"
          value={activeId}
          disabled={isPending}
          onChange={(event) => run(() => switchClassAction(event.target.value))}
        >
          {classes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {item.isArchived ? " (arsip)" : ""}
            </option>
          ))}
        </select>
      </label>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

export function ReminderForm({ classId, initial, isReadOnly }: { classId: string; initial: ReminderChoice; isReadOnly: boolean }) {
  const { run, isPending, error } = useAction();
  const [choice, setChoice] = useState(initial);
  const [isSaved, setIsSaved] = useState(false);
  function pick(next: ReminderChoice) {
    const previous = choice;
    setChoice(next);
    setIsSaved(false);
    run(
      async () => {
        const result = await setReminderAction({ classId, choice: next });
        if (result.error !== undefined) setChoice(previous);
        return result;
      },
      () => setIsSaved(true),
    );
  }
  return (
    <fieldset disabled={isReadOnly}>
      <legend className="sr-only">Waktu pengingat</legend>
      <div className="divide-y divide-line border-y border-line">
        {(Object.keys(REMINDER_LABEL) as ReminderChoice[]).map((key) => (
          <label key={key} className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
            <input
              type="radio"
              name="pengingat"
              checked={choice === key}
              onChange={() => pick(key)}
              className="size-5 accent-emerald"
            />
            <span className={choice === key ? "font-semibold" : ""}>{REMINDER_LABEL[key]}</span>
          </label>
        ))}
      </div>
      <div className="mt-3 min-h-6 text-sm">
        <ErrorText>{error}</ErrorText>
        <p role="status" className="text-ink-soft">
          {isPending ? "Menyimpan…" : isSaved ? "Pilihan tersimpan." : ""}
        </p>
      </div>
    </fieldset>
  );
}
