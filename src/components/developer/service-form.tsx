"use client";

import { useState, useTransition, type FormEvent } from "react";
import { testService, updateService } from "@/app/developer/actions";
import type { ActionState } from "@/server/action";
import type { SettingSource } from "@/server/developer/services";
import type { ServiceId, SettingKey } from "@/lib/service-settings";

export interface FieldView {
  key: SettingKey;
  label: string;
  hint?: string;
  placeholder?: string;
  secret: boolean;
  source: SettingSource;
  value: string;
}

const SOURCE: Record<SettingSource, string> = {
  BROWSER: "Diatur di sini",
  ENV: "Dari berkas .env",
  EMPTY: "Belum diisi",
  UNREADABLE: "Tidak terbaca, isi ulang",
};

export function ServiceForm({ id, fields, testLabel, account }: { id: ServiceId; fields: FieldView[]; testLabel?: string; account: string }) {
  const [state, setState] = useState<ActionState>({});
  const [pending, startSave] = useTransition();
  const [test, setTest] = useState<ActionState>({});
  const [testing, startTest] = useTransition();
  const hasOwn = fields.some((field) => field.source === "BROWSER" || field.source === "UNREADABLE");

  // Tanpa `action` di <form>, React tidak mengosongkan isian saat gagal. Kunci API sering hanya tampil sekali.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form, (event.nativeEvent as SubmitEvent).submitter);
    startSave(async () => {
      setState({});
      setTest({});
      try {
        const next = await updateService(data);
        setState(next);
        if (!next.error) form.reset();
      } catch {
        setState({ error: "Koneksi terputus. Isian Anda masih ada, coba simpan lagi." });
      }
    });
  };

  const runTest = () =>
    startTest(async () => {
      setTest({});
      try {
        setTest(await testService(id));
      } catch {
        setTest({ error: "Koneksi terputus. Coba lagi saat jaringan kembali." });
      }
    });

  return (
    <div>
      <form method="post" onSubmit={submit} className="grid gap-5">
        <input type="hidden" name="service" value={id} />
        {fields.map((field) => {
          const inputId = `isi-${field.key}`;
          const isSet = field.source === "BROWSER" || field.source === "ENV";
          return (
            <div key={field.key} className="grid gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                <label htmlFor={inputId} className="font-semibold">
                  {field.label}
                </label>
                <span
                  id={`${inputId}-asal`}
                  className={`text-sm ${field.source === "UNREADABLE" ? "font-medium text-amber" : "text-ink-soft"}`}
                >
                  {SOURCE[field.source]}
                </span>
              </div>
              <input
                // Nilai baru dari server menggantikan isian lama setelah disimpan.
                key={`${field.source}-${field.value}`}
                id={inputId}
                name={field.key}
                type={field.secret ? "password" : "text"}
                defaultValue={field.value}
                placeholder={field.secret && isSet ? "Tersimpan. Isi hanya untuk mengganti." : field.placeholder}
                autoComplete={field.secret ? "new-password" : "off"}
                autoCapitalize="none"
                spellCheck={false}
                maxLength={500}
                aria-describedby={`${inputId}-asal${field.hint ? ` ${inputId}-bantu` : ""}`}
                className="field"
              />
              {field.hint && (
                <p id={`${inputId}-bantu`} className="text-sm text-ink-soft">
                  {field.hint}
                </p>
              )}
            </div>
          );
        })}
        <div className="grid gap-3 border-t border-line pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="grid gap-2">
            <label htmlFor={`sandi-${id}`} className="font-semibold">
              Kata sandi akun Anda
            </label>
            {/* Penampung nama akun, agar pengelola kata sandi tidak mengisi kolom layanan di atasnya. */}
            <input type="text" autoComplete="username" defaultValue={account} readOnly hidden />
            <input
              id={`sandi-${id}`}
              name="confirm"
              type="password"
              autoComplete="current-password"
              required
              className="field"
            />
          </div>
          <button name="intent" value="save" className="button-primary disabled:opacity-70" disabled={pending}>
            {pending ? "Memproses…" : "Simpan"}
          </button>
        </div>
        <p role="status" className={`text-sm font-medium empty:hidden ${state.error ? "text-amber" : "text-emerald"}`}>
          {state.error ?? state.success}
        </p>
        {hasOwn && (
          <button
            name="intent"
            value="clear"
            disabled={pending}
            className="min-h-11 justify-self-start font-medium text-ink-soft underline underline-offset-4 hover:text-ink"
          >
            Hapus isian yang diatur di sini
          </button>
        )}
      </form>
      {testLabel && (
        <div className="mt-5 border-t border-line pt-5">
          <button type="button" className="button-secondary disabled:opacity-70" disabled={testing} onClick={runTest}>
            {testing ? "Menguji…" : testLabel}
          </button>
          <p role="status" className={`mt-3 text-sm font-medium empty:hidden ${test.error ? "text-amber" : "text-emerald"}`}>
            {test.error ?? test.success}
          </p>
        </div>
      )}
    </div>
  );
}
