"use client";

import { useState, useTransition, type FormEvent } from "react";
import { createStaff, renewPassword, type StaffState } from "@/app/developer/akun/actions";

interface StaffRow {
  id: string;
  name: string;
  email: string;
  role: string;
}

const ROLES = [
  { value: "COORDINATOR_ADMIN", label: "Dosen Koordinator", effect: "Membuka semua kelas, mengubah rubrik, dan mengatur peran pengguna." },
  { value: "LECTURER", label: "Dosen", effect: "Membuat kelas, menilai mahasiswa, dan mengundang Guru Mitra." },
];

function useStaffAction(action: (form: FormData) => Promise<StaffState>) {
  const [state, setState] = useState<StaffState>({});
  const [pending, start] = useTransition();
  // Tanpa `action` di <form>, React tidak mengosongkan isian saat gagal.
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    start(async () => {
      setState({});
      try {
        const next = await action(data);
        setState(next);
        if (!next.error) form.reset();
      } catch {
        setState({ error: "Koneksi terputus. Periksa daftar akun sebelum mencoba lagi." });
      }
    });
  };
  return { state, pending, submit };
}

function Confirm({ id, account }: { id: string; account: string }) {
  return (
    <div className="grid gap-2">
      <label htmlFor={id} className="font-semibold">
        Kata sandi akun Anda
      </label>
      {/* Penampung nama akun, agar pengelola kata sandi tidak mengisi kolom email di atasnya. */}
      <input type="text" autoComplete="username" defaultValue={account} readOnly hidden />
      <input id={id} name="confirm" type="password" autoComplete="current-password" required maxLength={200} className="field" />
    </div>
  );
}

/** Kata sandi hanya tampil sekali, jadi panelnya harus langsung terlihat. */
const reveal = (node: HTMLElement | null) => node?.scrollIntoView({ block: "nearest" });

function Result({ state, loginUrl }: { state: StaffState; loginUrl: string }) {
  const [copied, setCopied] = useState<string>();
  const { error, result } = state;
  return (
    <div role="status" className="empty:hidden">
      {error && <p className="text-sm font-medium text-amber">{error}</p>}
      {result && !result.password && (
        <p className="text-sm font-medium text-emerald">
          Peran {result.email} sudah dinaikkan. Cara masuknya tetap seperti biasa.
        </p>
      )}
      {result?.password && (
        <div key={result.password} ref={reveal} className="grid scroll-my-6 gap-3 rounded-lg border border-line bg-surface p-4">
          <p className="font-semibold">Catat sekarang. Kata sandi ini tidak ditampilkan lagi.</p>
          <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-[auto_1fr]">
            <dt className="text-ink-soft">Email</dt>
            <dd className="wrap-anywhere select-all">{result.email}</dd>
            <dt className="text-ink-soft">Kata sandi sementara</dt>
            <dd>
              <code className="font-semibold select-all">{result.password}</code>
            </dd>
          </dl>
          <p className="text-sm text-ink-soft">
            Kirimkan langsung kepada pemilik akun, lalu minta ia menggantinya di halaman Akun setelah masuk.
          </p>
          <button
            type="button"
            className="button-secondary justify-self-start"
            onClick={async () => {
              const text = `Ruang belajar Permata: ${loginUrl}\nEmail: ${result.email}\nKata sandi sementara: ${result.password}`;
              await navigator.clipboard.writeText(text).then(() => setCopied(result.password), () => setCopied(undefined));
            }}
          >
            {copied === result.password ? "Tersalin" : "Salin data masuk"}
          </button>
        </div>
      )}
    </div>
  );
}

function Row({ row, account, loginUrl }: { row: StaffRow; account: string; loginUrl: string }) {
  const { state, pending, submit } = useStaffAction(renewPassword);
  return (
    <li className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[1fr_auto]">
      <div className="min-w-0 wrap-anywhere">
        <p className="font-semibold">{row.name}</p>
        <p className="text-sm text-ink-soft">{row.email}</p>
      </div>
      <p>{row.role}</p>
      <details className="sm:col-span-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
          Buat kata sandi baru
        </summary>
        <form method="post" onSubmit={submit} className="mt-2 grid max-w-md gap-4 pb-2">
          <input type="hidden" name="userId" value={row.id} />
          <p className="text-sm text-ink-soft">Kata sandi lama {row.name} langsung tidak berlaku.</p>
          <Confirm id={`sandi-${row.id}`} account={account} />
          <button className="button-secondary justify-self-start disabled:opacity-70" disabled={pending}>
            {pending ? "Memproses…" : "Buat kata sandi baru"}
          </button>
          <Result state={state} loginUrl={loginUrl} />
        </form>
      </details>
    </li>
  );
}

export function StaffForm({ staff, account, loginUrl }: { staff: StaffRow[]; account: string; loginUrl: string }) {
  const { state, pending, submit } = useStaffAction(createStaff);
  return (
    <div className="mt-8 grid gap-x-16 gap-y-12 border-t border-line pt-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <section aria-labelledby="judul-tambah">
        <h2 id="judul-tambah" className="text-xl font-bold">
          Tambah akun
        </h2>
        <form method="post" onSubmit={submit} className="mt-5 grid gap-5">
          <div className="grid gap-2">
            <label htmlFor="nama" className="font-semibold">
              Nama lengkap
            </label>
            <input id="nama" name="name" required minLength={2} maxLength={120} autoComplete="off" className="field" />
          </div>
          <div className="grid gap-2">
            <label htmlFor="email" className="font-semibold">
              Email
            </label>
            <input id="email" name="email" type="email" required maxLength={254} autoComplete="off" autoCapitalize="none" spellCheck={false} className="field" />
          </div>
          <fieldset className="grid gap-3">
            <legend className="mb-2 font-semibold">Peran</legend>
            {ROLES.map(({ value, label, effect }) => (
              <label key={value} className="flex cursor-pointer items-start gap-3">
                <input type="radio" name="role" value={value} required className="mt-1 size-5 shrink-0 accent-emerald" />
                <span>
                  <span className="font-medium">{label}</span>
                  <span className="block text-sm text-ink-soft">{effect}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Confirm id="sandi-tambah" account={account} />
          <button className="button-primary justify-self-start disabled:opacity-70" disabled={pending}>
            {pending ? "Memproses…" : "Buat akun"}
          </button>
          <Result state={state} loginUrl={loginUrl} />
        </form>
      </section>
      <section aria-labelledby="judul-daftar">
        <h2 id="judul-daftar" className="text-xl font-bold">
          Akun terdaftar
        </h2>
        {staff.length === 0 ? (
          <p className="mt-3 text-ink-soft">Belum ada akun dosen. Mulailah dengan satu Dosen Koordinator.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {staff.map((row) => (
              <Row key={row.id} row={row} account={account} loginUrl={loginUrl} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
