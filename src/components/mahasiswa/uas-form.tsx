"use client";

import { useState } from "react";
import { saveUasAction } from "@/app/mahasiswa/actions";
import type { UasView } from "@/server/student/portfolio";
import { ConfirmDialog } from "./confirm-dialog";
import { shortWhen } from "./format";
import { ErrorText, Status } from "./ui";
import { useAction } from "./use-action";

export function UasForm({ uas, isReadOnly }: { uas: UasView; isReadOnly: boolean }) {
  const { run, isPending, error } = useAction();
  const [items, setItems] = useState(uas.items);
  const [reflection, setReflection] = useState(uas.reflection);
  const [externalUrl, setExternalUrl] = useState(uas.externalUrl);
  const [isSaved, setIsSaved] = useState(false);
  const isLocked = uas.isLocked || isReadOnly;
  const missing = [
    ...items.filter((item) => !item.isComplete).map((item) => item.title),
    ...(reflection.trim() ? [] : ["Refleksi"]),
  ];
  const save = (submit: boolean) =>
    run(
      () =>
        saveUasAction(
          { classId: uas.classId, reflection, externalUrl, items: items.map(({ id, isComplete, note }) => ({ id, isComplete, note })) },
          submit,
        ),
      () => setIsSaved(true),
    );
  const change = (id: string, patch: Partial<(typeof items)[number]>) => {
    setIsSaved(false);
    setItems(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  if (isLocked) {
    return (
      <div className="max-w-3xl">
        {uas.submittedAt && (
          <p>
            <Status tone="done">Dikumpulkan {shortWhen(uas.submittedAt)}</Status>
            <span className="mt-1 block text-ink-soft">Portofolio hanya dapat dibaca sampai dosen membukanya kembali.</span>
          </p>
        )}
        <ul className="mt-5 divide-y divide-line border-y border-line">
          {uas.items.map((item) => (
            <li key={item.id} className="py-3">
              <span className="font-semibold">{item.title}</span>
              <span className="block text-ink-soft">{item.note || (item.isComplete ? "Lengkap" : "Belum lengkap")}</span>
            </li>
          ))}
        </ul>
        {uas.reflection && (
          <>
            <h3 className="mt-6 font-bold">Refleksi</h3>
            <p className="mt-2 max-w-[68ch] whitespace-pre-line">{uas.reflection}</p>
          </>
        )}
        {uas.externalUrl && (
          <a href={uas.externalUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center font-semibold break-all text-emerald underline underline-offset-4">
            {uas.externalUrl}
          </a>
        )}
      </div>
    );
  }

  return (
    <form
      className="max-w-3xl"
      onSubmit={(event) => {
        event.preventDefault();
        save(false);
      }}
    >
      {uas.wasReopened && (
        <p className="mb-5">
          <Status tone="active">Dosen membuka kembali portofolio ini untuk diperbaiki</Status>
        </p>
      )}
      <ul className="divide-y divide-line border-y border-line">
        {items.map((item) => (
          <li key={item.id} className="grid items-center gap-x-6 gap-y-2 py-3 sm:grid-cols-[1fr_18rem]">
            <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
              <input
                type="checkbox"
                checked={item.isComplete}
                onChange={(event) => change(item.id, { isComplete: event.target.checked })}
                className="size-5 shrink-0 accent-emerald"
              />
              {item.title}
            </label>
            <input
              aria-label={`Keterangan ${item.title}`}
              placeholder="Keterangan singkat"
              maxLength={500}
              value={item.note}
              onChange={(event) => change(item.id, { note: event.target.value })}
              className="field text-[0.95rem] placeholder:text-ink-soft"
            />
          </li>
        ))}
      </ul>
      <label className="mt-6 grid gap-2 font-semibold">
        Refleksi satu semester
        <textarea
          rows={6}
          maxLength={6000}
          value={reflection}
          onChange={(event) => {
            setIsSaved(false);
            setReflection(event.target.value);
          }}
          className="field py-3 font-normal"
        />
      </label>
      <label className="mt-4 grid gap-2 font-semibold">
        Tautan pendukung (boleh dikosongkan)
        <input
          type="url"
          inputMode="url"
          placeholder="https://"
          value={externalUrl}
          onChange={(event) => {
            setIsSaved(false);
            setExternalUrl(event.target.value);
          }}
          className="field font-normal placeholder:text-ink-soft"
        />
      </label>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button className="button-secondary" disabled={isPending}>
          {isPending ? "Menyimpan…" : "Simpan draf"}
        </button>
        <ConfirmDialog
          trigger={
            <button type="button" className="button-primary disabled:opacity-50" disabled={isPending || missing.length > 0}>
              Kumpulkan portofolio
            </button>
          }
          title="Kumpulkan portofolio UAS?"
          description="Setelah dikumpulkan, portofolio hanya dapat dibaca. Perubahan hanya mungkin bila dosen membukanya kembali."
          confirmLabel="Kumpulkan portofolio"
          onConfirm={() => save(true)}
        />
        <span role="status" className="text-sm font-medium text-emerald">
          {isSaved && !isPending ? "Draf tersimpan." : ""}
        </span>
      </div>
      {missing.length > 0 && (
        <p className="mt-3 text-sm text-ink-soft">Sebelum dikumpulkan, lengkapi: {missing.join(", ")}.</p>
      )}
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
