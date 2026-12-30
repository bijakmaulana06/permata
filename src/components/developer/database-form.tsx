"use client";

import { useState, useTransition, type FormEvent } from "react";
import { connectDatabase, runDatabaseTask, type ConnectState } from "@/app/developer/database/actions";
import type { ActionState } from "@/server/action";

const LOST = "Koneksi terputus. Muat ulang halaman untuk melihat keadaan terakhir.";

export function ConnectForm({ account, isConnected }: { account: string; isConnected: boolean }) {
  const [state, setState] = useState<ConnectState>({});
  const [pending, start] = useTransition();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form, (event.nativeEvent as SubmitEvent).submitter);
    start(async () => {
      setState({});
      try {
        const next = await connectDatabase(data);
        setState(next);
        if (next.success) form.reset();
      } catch {
        setState({ error: LOST });
      }
    });
  };

  return (
    <form method="post" onSubmit={submit} className="grid content-start gap-5">
      <div className="grid gap-2">
        <label htmlFor="alamat-supabase" className="font-semibold">
          Alamat Transaction pooler
        </label>
        <input
          id="alamat-supabase"
          name="url"
          type="password"
          required
          maxLength={500}
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck={false}
          placeholder={isConnected ? "Tersimpan. Isi hanya untuk mengganti." : "postgresql://postgres.xxxx:sandi@…pooler.supabase.com:6543/postgres"}
          aria-describedby="alamat-supabase-bantu"
          className="field"
        />
        <p id="alamat-supabase-bantu" className="text-sm text-ink-soft">
          Disimpan terenkripsi di D1 dan tidak pernah ditampilkan lagi.
        </p>
      </div>
      <div className="grid gap-3 border-t border-line pt-5 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="grid gap-2">
          <label htmlFor="sandi-database" className="font-semibold">
            Kata sandi akun Anda
          </label>
          <input type="text" autoComplete="username" defaultValue={account} readOnly hidden />
          <input id="sandi-database" name="confirm" type="password" autoComplete="current-password" required className="field" />
        </div>
        <button name="intent" value="save" className="button-primary disabled:opacity-70" disabled={pending}>
          {pending ? "Menyambungkan…" : isConnected ? "Ganti alamat" : "Sambungkan"}
        </button>
      </div>
      {state.needsChoice && (
        <div role="alert" className="rounded-lg border border-line bg-surface p-4">
          <p className="font-semibold">Supabase ini sudah berisi data Permata.</p>
          <p className="mt-1 text-ink-soft">
            Bila dipakai, isi D1 saat ini diganti seluruhnya dengan isi Supabase. Anda akan masuk memakai akun Developer
            yang ada di sana. Bila ragu, sambungkan proyek Supabase lain yang masih kosong.
          </p>
          <button name="intent" value="remote" className="button-secondary mt-4 disabled:opacity-70" disabled={pending}>
            Pakai data dari Supabase
          </button>
        </div>
      )}
      <p role="status" className={`text-sm font-medium empty:hidden ${state.error ? "text-amber" : "text-emerald"}`}>
        {state.error ?? state.success}
      </p>
    </form>
  );
}

export function DatabaseTask({ task, label, busyLabel, hint }: { task: string; label: string; busyLabel: string; hint: string }) {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      setState({});
      try {
        setState(await runDatabaseTask(task));
      } catch {
        setState({ error: LOST });
      }
    });
  return (
    <div className="grid content-start justify-items-start gap-2">
      <button type="button" className="button-secondary disabled:opacity-70" disabled={pending} onClick={run}>
        {pending ? busyLabel : label}
      </button>
      <p className="text-sm text-ink-soft">{hint}</p>
      <p role="status" className={`text-sm font-medium empty:hidden ${state.error ? "text-amber" : "text-emerald"}`}>
        {state.error ?? state.success}
      </p>
    </div>
  );
}
