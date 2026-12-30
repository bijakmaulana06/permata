"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { enterDemo } from "@/app/demo/actions";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import type { DemoRole } from "@/server/demo/persona";
import { isRedirect } from "./is-redirect";

/** Satu klik masuk. Akun nyata yang sedang masuk harus dikonfirmasi dahulu. */
export function PersonaEntry({
  role,
  label,
  realName,
  isPrimary,
  teacherHref,
}: {
  role: DemoRole;
  label: string;
  /** Nama akun nyata yang sedang masuk, bila ada. */
  realName: string | null;
  isPrimary: boolean;
  teacherHref: string;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const className = `${isPrimary ? "button-primary" : "button-secondary"} w-full sm:w-64`;

  if (role === "teacher") {
    return (
      <Link href={teacherHref} className={className}>
        Buka lembar {label}
      </Link>
    );
  }

  function enter(leaveRealAccount: boolean) {
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await enterDemo(role as Exclude<DemoRole, "teacher">, leaveRealAccount);
        setError(state.error);
      } catch (cause) {
        if (!isRedirect(cause)) setError("Koneksi terputus. Coba lagi saat jaringan kembali.");
      }
    });
  }

  return (
    <div className="grid w-full gap-2 sm:w-64">
      <button
        type="button"
        className={className}
        disabled={pending}
        onClick={() => (realName ? setConfirming(true) : enter(false))}
      >
        {pending ? "Membuka…" : `Masuk sebagai ${label}`}
      </button>
      {!confirming && (
        <p role="alert" className="text-sm font-medium text-amber empty:hidden">
          {error}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Keluar dari akun Anda?"
        description={
          <p>
            Masuk ke Mode Demo akan mengeluarkan akun {realName} dari peramban ini. Data akun itu tetap aman, dan Anda
            dapat masuk lagi kapan saja.
          </p>
        }
        confirmLabel={`Keluar dan masuk sebagai ${label}`}
        pendingLabel="Membuka…"
        pending={pending}
        error={error}
        onConfirm={() => enter(true)}
      />
    </div>
  );
}
