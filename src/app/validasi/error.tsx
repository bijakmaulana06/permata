"use client";

import { ValidationMessage } from "@/components/validasi/validation-message";

export default function ValidationError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <ValidationMessage title="Lembar validasi belum dapat dimuat">
      <p className="text-lg text-ink-soft">
        Ada gangguan sementara. Isian yang sudah Anda tulis tetap tersimpan di perangkat ini.
      </p>
      <button type="button" className="button-primary justify-self-start" onClick={() => retry()}>
        Muat ulang lembar
      </button>
    </ValidationMessage>
  );
}
