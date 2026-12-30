"use client";

import { useActionState } from "react";
import { setUp } from "@/app/siapkan/actions";

const FIELDS = [
  { name: "code", label: "Kode penyiapan", type: "text", autoComplete: "off", hint: "Kode ini ditampilkan saat web dipasang." },
  { name: "email", label: "Email Developer", type: "email", autoComplete: "username" },
  { name: "password", label: "Kata sandi", type: "password", autoComplete: "new-password", hint: "Sedikitnya 10 karakter." },
  { name: "repeat", label: "Ulangi kata sandi", type: "password", autoComplete: "new-password" },
];

export function SetupForm() {
  const [state, action, pending] = useActionState(setUp, {});
  return (
    <form action={action} className="grid gap-5">
      {FIELDS.map(({ name, label, type, autoComplete, hint }) => (
        <div key={name} className="grid gap-2">
          <label htmlFor={name} className="font-semibold">
            {label}
          </label>
          <input
            id={name}
            name={name}
            type={type}
            required
            maxLength={200}
            autoComplete={autoComplete}
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby={hint ? `${name}-bantu` : undefined}
            className="field"
          />
          {hint && (
            <p id={`${name}-bantu`} className="text-sm text-ink-soft">
              {hint}
            </p>
          )}
        </div>
      ))}
      <button className="button-primary disabled:opacity-70" disabled={pending}>
        {pending ? "Menyiapkan…" : "Buat akun"}
      </button>
      <p role="alert" className="text-sm font-medium text-amber empty:hidden">
        {state.error}
      </p>
    </form>
  );
}
