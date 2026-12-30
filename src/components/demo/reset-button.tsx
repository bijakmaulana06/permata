"use client";

import { useState, useTransition } from "react";
import { resetDemoData } from "@/app/demo/actions";
import { ConfirmDialog } from "@/components/admin/confirm-dialog";
import { isRedirect } from "./is-redirect";

export function ResetButton({ fromTeacher = false, className }: { fromTeacher?: boolean; className: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, startTransition] = useTransition();

  function reset() {
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await resetDemoData(fromTeacher);
        setError(state.error);
        setDone(state.success);
        if (!state.error) setOpen(false);
      } catch (cause) {
        if (isRedirect(cause)) setOpen(false);
        else setError("Koneksi terputus. Coba lagi saat jaringan kembali.");
      }
    });
  }

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}>
        Atur ulang data demo
      </button>
      <span role="status" className="text-sm font-medium text-emerald empty:hidden">
        {done}
      </span>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Atur ulang data demo?"
        description={
          <>
            <p>
              Semua perubahan di kelas simulasi dihapus dan data contoh dipasang kembali. Kelas nyata tidak tersentuh.
            </p>
            <p>Kelas simulasi dipakai bersama. Penguji lain yang sedang masuk perlu masuk lagi.</p>
          </>
        }
        confirmLabel="Atur ulang"
        pendingLabel="Mengatur ulang…"
        pending={pending}
        error={error}
        onConfirm={reset}
      />
    </>
  );
}
