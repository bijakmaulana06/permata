"use client";

import { useState, useTransition } from "react";
import { isRedirect } from "@/components/demo/is-redirect";
import type { Result } from "@/server/student/result";

/** Menjalankan Server Action berdata dengan keadaan tunggu dan pesan galat yang seragam. */
export function useAction() {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function run<T>(call: () => Promise<Result<T>>, onDone?: (data: T) => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await call();
        if (result.error !== undefined) setError(result.error);
        else onDone?.(result.data);
      } catch (cause) {
        // Misalnya sesi berakhir: halaman sudah berpindah ke Masuk.
        if (isRedirect(cause)) return;
        setError("Koneksi terputus. Periksa jaringan Anda, lalu coba lagi.");
      }
    });
  }
  return { run, isPending, error, setError };
}
