"use client";

import { AlertDialog } from "radix-ui";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type ReactNode } from "react";
import { isRedirect } from "@/components/demo/is-redirect";
import { FormNote } from "@/components/lms/form-note";
import type { ActionState } from "@/server/action";

/** Menjalankan Server Action dari tombol atau formulir, dengan keadaan sibuk dan pesannya. */
export function useServerAction() {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  function run<T extends ActionState>(action: () => Promise<T>, onSuccess?: (result: T) => void) {
    if (pending) return;
    setState({});
    start(async () => {
      try {
        const result = await action();
        start(() => {
          setState(result);
          if (!result.error) onSuccess?.(result);
        });
      } catch (error) {
        if (isRedirect(error)) return;
        start(() => setState({ error: "Perubahan belum tersimpan. Periksa koneksi, lalu coba lagi." }));
      }
    });
  }
  return { state, setState, pending, run };
}

export function ActionButton({
  action,
  children,
  busy = "Memproses",
  className = "button-secondary",
  disabled,
}: {
  action: () => Promise<ActionState>;
  children: ReactNode;
  busy?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { state, pending, run } = useServerAction();
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button type="button" className={`${className} disabled:opacity-60`} disabled={pending || disabled} onClick={() => run(action)}>
        {pending ? busy : children}
      </button>
      <FormNote state={state} />
    </span>
  );
}

/** Dialog konfirmasi untuk tindakan yang berdampak pada mahasiswa. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  children,
  confirmLabel,
  onConfirm,
  pending,
  disabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  pending?: boolean;
  /** Benar selama isian di dalam dialog belum lengkap. */
  disabled?: boolean;
}) {
  return (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
        <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[85dvh] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-surface p-6">
          <AlertDialog.Title className="text-xl font-bold tracking-tight">{title}</AlertDialog.Title>
          <AlertDialog.Description asChild>
            <div className="mt-3 space-y-3 text-ink-soft">{children}</div>
          </AlertDialog.Description>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <AlertDialog.Cancel className="button-secondary">Batal</AlertDialog.Cancel>
            <button type="button" className="button-primary disabled:opacity-60" disabled={pending || disabled} onClick={onConfirm}>
              {pending ? "Memproses" : confirmLabel}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function CopyButton({ text, children, className = "button-secondary" }: { text: string; children: ReactNode; className?: string }) {
  const [result, setResult] = useState<"idle" | "copied" | "manual">("idle");
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (result === "manual") area.current?.select();
  }, [result]);
  return (
    <div>
      <button
        type="button"
        className={className}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setResult("copied");
          } catch {
            setResult("manual");
          }
        }}
      >
        {children}
      </button>
      <p role="status" className="mt-1 text-sm font-medium text-emerald empty:hidden">
        {result === "copied" ? "Tersalin." : ""}
      </p>
      {result === "manual" && (
        <label className="mt-2 block text-sm">
          Peramban menolak penyalinan otomatis. Salin teks ini:
          <textarea ref={area} readOnly value={text} rows={5} className="field mt-1 py-2" />
        </label>
      )}
    </div>
  );
}

/**
 * Baris skor 1 sampai 4. Tekan angka untuk mengisi dan pindah ke baris
 * berikutnya; panah atas dan bawah berpindah baris tanpa mengubah skor.
 */
export function ScoreRow({
  name,
  label,
  description,
  levels,
  value,
  onChange,
  disabled,
}: {
  name: string;
  label: string;
  description?: ReactNode;
  /** Arti skor 1 sampai 4 untuk pembaca layar dan petunjuk. */
  levels: readonly string[];
  value: number | null;
  onChange: (score: number) => void;
  disabled?: boolean;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLFieldSetElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const rows = [...(event.currentTarget.closest("[data-score-sheet]")?.querySelectorAll<HTMLElement>("[data-score-row]") ?? [])];
    const focusRow = (offset: number) => {
      const row = rows[rows.indexOf(event.currentTarget) + offset];
      (row?.querySelector<HTMLInputElement>("input:checked") ?? row?.querySelector("input"))?.focus();
    };
    if (/^[1-4]$/.test(event.key)) {
      event.preventDefault();
      onChange(Number(event.key));
      focusRow(1);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      focusRow(event.key === "ArrowDown" ? 1 : -1);
    }
  }
  return (
    <fieldset
      data-score-row
      disabled={disabled}
      onKeyDown={onKeyDown}
      className="@container scroll-my-32 border-t border-line py-3"
    >
      <legend className="sr-only">{label}</legend>
      <div className="grid gap-x-5 gap-y-2 @lg:grid-cols-[1fr_auto] @lg:items-center">
        <div aria-hidden={description ? undefined : true}>
          <p className="font-semibold">{label}</p>
          {description && <div className="text-sm text-ink-soft">{description}</div>}
        </div>
        <div className="flex gap-1.5">
          {[1, 2, 3, 4].map((score) => (
            <label key={score} className="relative" title={levels[score - 1]}>
              <input
                type="radio"
                name={name}
                value={score}
                checked={value === score}
                onChange={() => onChange(score)}
                className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-lg"
                aria-label={`${score}, ${levels[score - 1]}`}
              />
              <span className="pointer-events-none flex size-11 items-center justify-center rounded-lg border border-control bg-surface font-semibold tabular-nums peer-checked:border-emerald peer-checked:bg-emerald peer-checked:text-white peer-disabled:opacity-60">
                {score}
              </span>
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}

/** Memberi peringatan peramban bila halaman ditutup saat ada isian yang belum disimpan. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}
