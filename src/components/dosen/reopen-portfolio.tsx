"use client";

import { useState } from "react";
import { reopenUas } from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import { ConfirmDialog, useServerAction } from "./client";

export function ReopenPortfolio({ classId, portfolioId, name }: { classId: string; portfolioId: string; name: string }) {
  const [asking, setAsking] = useState(false);
  const { state, pending, run } = useServerAction();
  return (
    <>
      <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setAsking(true)}>
        Buka kembali<span className="sr-only"> portofolio {name}</span>
      </button>
      <FormNote state={state} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={`Buka kembali portofolio ${name}?`}
        confirmLabel="Buka kembali"
        pending={pending}
        onConfirm={() => run(() => reopenUas(classId, portfolioId), () => setAsking(false))}
      >
        <p>Portofolio tidak lagi berstatus terkirim. Mahasiswa mendapat pemberitahuan dan harus mengirimnya ulang.</p>
      </ConfirmDialog>
    </>
  );
}
