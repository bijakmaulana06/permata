"use client";

import { Dialog } from "radix-ui";
import { cloneElement, useCallback, useEffect, useRef, useState, useTransition, type FormEvent, type ReactElement } from "react";
import { finishStoryAttachment, sendStory } from "@/app/(publik)/actions";
import type { StoryFormMode } from "@/server/publik/story-form";
import { ATTACHMENT_TYPES, fieldErrors, STORY_BODY, STORY_ROLES, storySchema, type StoryField } from "./cerita";
import { world } from "./dunia";

interface TurnstileApi {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
const turnstile = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;
const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let turnstileScript: Promise<void> | null = null;
function loadTurnstile() {
  turnstileScript ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = TURNSTILE_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      turnstileScript = null;
      script.remove();
      reject(new Error("Turnstile tidak termuat."));
    };
    document.head.append(script);
  });
  return turnstileScript;
}

export function StoryDrawer({ mode, attachments }: { mode: StoryFormMode; attachments: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        world.setLocked(next);
      }}
    >
      <Dialog.Trigger className="tombol-terang">Tulis cerita penerapan</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="laci-latar" />
        <Dialog.Content className="laci publik-malam" data-lenis-prevent>
          <div className="p-5 sm:p-9">
            <div className="flex items-start justify-between gap-4">
              <Dialog.Title className="judul-3">Cerita penerapan</Dialog.Title>
              <Dialog.Close className="button-secondary shrink-0">Tutup</Dialog.Close>
            </div>
            <Dialog.Description className="mt-3 text-ink-soft">
              Moderator membaca setiap cerita sebelum menampilkannya. Email dan lampiran tidak pernah ditampilkan.
            </Dialog.Description>
            {mode.kind === "UNAVAILABLE" ? (
              <p className="mt-8 rounded-lg border border-amber p-4">
                Formulir belum tersedia karena pemeriksaan keamanan belum diatur. Silakan kembali lagi nanti.
              </p>
            ) : (
              <StoryForm siteKey={mode.kind === "TURNSTILE" ? mode.siteKey : null} attachments={attachments} />
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function StoryForm({ siteKey, attachments }: { siteKey: string | null; attachments: boolean }) {
  const form = useRef<HTMLFormElement>(null);
  const captcha = useRef<HTMLDivElement>(null);
  const captchaId = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const [errors, setErrors] = useState<Partial<Record<StoryField, string>>>({});
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState<{ attachment: "none" | "saved" | "failed" } | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !captcha.current) return;
        captchaId.current = turnstile()!.render(captcha.current, {
          sitekey: siteKey,
          language: "id",
          callback: setToken,
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => !cancelled && setMessage("Pemeriksaan keamanan tidak termuat. Periksa jaringan, lalu buka kembali formulir ini."));
    return () => {
      cancelled = true;
      if (captchaId.current) turnstile()?.remove(captchaId.current);
      captchaId.current = null;
    };
  }, [siteKey]);

  const showErrors = useCallback((next: Partial<Record<StoryField, string>>) => {
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }, []);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const picked = data.get("attachment");
    const file = picked instanceof File && picked.size > 0 ? picked : null;
    const input = {
      ...Object.fromEntries(["name", "institution", "email", "role", "context", "body"].map((key) => [key, data.get(key)])),
      ...(file && { attachment: { fileName: file.name, contentType: file.type, sizeBytes: file.size } }),
    };
    const parsed = storySchema.safeParse(input);
    setMessage("");
    if (!parsed.success) {
      showErrors(fieldErrors(parsed.error));
      setMessage("Beberapa isian perlu diperbaiki.");
      return;
    }
    if (siteKey && !token) return setMessage("Selesaikan pemeriksaan keamanan sebelum mengirim.");
    setErrors({});

    startTransition(async () => {
      try {
        const result = await sendStory(parsed.data, token);
        if (result.error) {
          // Token Turnstile hanya berlaku sekali.
          if (captchaId.current) turnstile()?.reset(captchaId.current);
          setToken("");
          if (result.fields) showErrors(result.fields);
          return setMessage(result.error);
        }
        if (!file || !result.upload) return setSent({ attachment: "none" });
        const saved = await fetch(result.upload.url, { method: "PUT", body: file })
          .then((response) => (response.ok ? finishStoryAttachment(result.upload!.ticket) : { error: "gagal" }))
          .catch(() => ({ error: "gagal" }));
        setSent({ attachment: saved.error ? "failed" : "saved" });
      } catch {
        setMessage("Cerita belum terkirim. Periksa jaringan, lalu coba lagi.");
      }
    });
  };

  if (sent) {
    return (
      <div role="status" className="mt-8 border-t border-line pt-6">
        <p className="text-xl font-bold">Cerita terkirim</p>
        <p className="mt-2">Moderator akan memeriksanya. Cerita tampil di halaman ini setelah disetujui.</p>
        {sent.attachment === "saved" && <p className="mt-2">Lampiran ikut tersimpan.</p>}
        {sent.attachment === "failed" && (
          <p className="mt-2 text-amber">Lampiran gagal diunggah, tetapi cerita Anda sudah kami terima tanpa lampiran.</p>
        )}
      </div>
    );
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="mt-8 grid gap-5 sm:grid-cols-2">
      <Field name="name" label="Nama" error={errors.name}>
        <input autoComplete="name" className="field" maxLength={120} />
      </Field>
      <Field name="email" label="Email" error={errors.email}>
        <input type="email" autoComplete="email" className="field" maxLength={200} />
      </Field>
      <Field name="institution" label="Institusi atau sekolah" error={errors.institution}>
        <input autoComplete="organization" className="field" maxLength={160} />
      </Field>
      <Field name="role" label="Peran" error={errors.role}>
        <select className="field" defaultValue="">
          <option value="" disabled>
            Pilih peran
          </option>
          {STORY_ROLES.map((role) => (
            <option key={role}>{role}</option>
          ))}
        </select>
      </Field>
      <Field name="context" label="Fase atau konteks" hint="Misalnya: Fase 4, mata kuliah bahan ajar, 32 mahasiswa." error={errors.context} wide>
        <input className="field" maxLength={200} />
      </Field>
      <Field name="body" label="Cerita" hint={`Apa yang berjalan baik, dan apa yang perlu disesuaikan? Sedikitnya ${STORY_BODY.min} karakter.`} error={errors.body} wide>
        <textarea rows={7} className="field py-3" maxLength={STORY_BODY.max} />
      </Field>
      {attachments ? (
        <Field name="attachment" label="Lampiran (opsional)" hint="Foto JPG, PNG, WebP, atau PDF. Paling besar 10 MB. Jangan menyertakan data pribadi siswa." error={errors.attachment} wide>
          <input type="file" accept={ATTACHMENT_TYPES.join(",")} className="field py-2.5" />
        </Field>
      ) : (
        <p className="text-ink-soft sm:col-span-2">Lampiran belum dapat diterima karena penyimpanan berkas belum diatur. Cerita tetap dapat dikirim.</p>
      )}
      {siteKey && <div ref={captcha} className="min-h-16 sm:col-span-2" />}
      <div className="sm:col-span-2">
        {message && (
          <p role="alert" className="mb-4 font-medium text-amber">
            {message}
          </p>
        )}
        <button type="submit" disabled={pending} className="button-primary disabled:opacity-70">
          {pending ? "Mengirim cerita" : "Kirim cerita"}
        </button>
      </div>
    </form>
  );
}

function Field({ name, label, hint, error, wide, children }: { name: StoryField; label: string; hint?: string; error?: string; wide?: boolean; children: ReactElement<Record<string, unknown>> }) {
  const id = `cerita-${name}`;
  const described = [hint && `${id}-petunjuk`, error && `${id}-galat`].filter(Boolean).join(" ") || undefined;
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <label htmlFor={id} className="mb-1.5 block font-semibold">
        {label}
      </label>
      {hint && (
        <p id={`${id}-petunjuk`} className="mb-2 text-ink-soft">
          {hint}
        </p>
      )}
      {cloneElement(children, { id, name, "aria-describedby": described, "aria-invalid": error ? true : undefined })}
      {error && (
        <p id={`${id}-galat`} className="mt-1.5 font-medium text-amber">
          {error}
        </p>
      )}
    </div>
  );
}
