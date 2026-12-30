"use client";

import { useActionState } from "react";
import { loginWithGoogle, loginWithLink, loginWithPassword } from "./actions";

function ErrorNote({ message }: { message?: string }) {
  return (
    <p role="alert" className="text-sm font-medium text-amber empty:hidden">
      {message}
    </p>
  );
}

export function LoginForms({ google, email }: { google: boolean; email: boolean }) {
  const [password, passwordAction, passwordPending] = useActionState(loginWithPassword, {});
  const [link, linkAction, linkPending] = useActionState(loginWithLink, {});

  return (
    <div className="grid gap-8">
      {google && (
        <form action={loginWithGoogle}>
          <button className="button-secondary w-full">Masuk dengan Google</button>
        </form>
      )}

      <form action={passwordAction} className="grid gap-4">
        <div className="grid gap-2">
          <label htmlFor="email" className="font-semibold">
            Email
          </label>
          <input id="email" name="email" type="email" autoComplete="username" required className="field" />
        </div>
        <div className="grid gap-2">
          <label htmlFor="password" className="font-semibold">
            Kata sandi
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            className="field"
          />
        </div>
        <ErrorNote message={password.error} />
        <button className="button-primary" disabled={passwordPending}>
          {passwordPending ? "Memeriksa…" : "Masuk"}
        </button>
      </form>

      {email && (
        <form action={linkAction} className="grid gap-4 border-t border-line pt-8">
          <div className="grid gap-2">
            <label htmlFor="link-email" className="font-semibold">
              Baru pertama kali masuk atau lupa kata sandi?
            </label>
            <p id="link-hint" className="text-ink-soft">
              Kami kirimkan tautan sekali pakai ke email Anda.
            </p>
            <input
              id="link-email"
              name="email"
              type="email"
              autoComplete="email"
              aria-describedby="link-hint"
              required
              className="field"
            />
          </div>
          <ErrorNote message={link.error} />
          <button className="button-secondary" disabled={linkPending}>
            {linkPending ? "Mengirim…" : "Kirim tautan masuk"}
          </button>
        </form>
      )}
    </div>
  );
}
