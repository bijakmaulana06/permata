"use client";

import { useActionState } from "react";
import { setPassword } from "./actions";

export function PasswordForm({ hasPassword, minLength }: { hasPassword: boolean; minLength: number }) {
  const [state, action, pending] = useActionState(setPassword, {});
  const fields = [
    ...(hasPassword ? [{ name: "current", label: "Kata sandi saat ini", autoComplete: "current-password" }] : []),
    { name: "password", label: `Kata sandi baru, sedikitnya ${minLength} karakter`, autoComplete: "new-password" },
    { name: "confirmation", label: "Ulangi kata sandi baru", autoComplete: "new-password" },
  ];

  return (
    <form action={action} className="grid max-w-md gap-4">
      {fields.map((field) => (
        <div key={field.name} className="grid gap-2">
          <label htmlFor={field.name} className="font-semibold">
            {field.label}
          </label>
          <input
            id={field.name}
            name={field.name}
            type="password"
            autoComplete={field.autoComplete}
            minLength={field.name === "current" ? undefined : minLength}
            required
            className="field"
          />
        </div>
      ))}
      <p role="status" className={`text-sm font-medium empty:hidden ${state.error ? "text-amber" : "text-emerald"}`}>
        {state.error ?? state.success}
      </p>
      <button className="button-primary" disabled={pending}>
        {pending ? "Menyimpan…" : "Simpan kata sandi"}
      </button>
    </form>
  );
}
