"use client";

import { useState, useTransition } from "react";
import { getFileLink } from "@/app/validasi/[token]/actions";
import type { SheetFile } from "@/server/validation/sheet";
import { formatBytes } from "./format";

function FileRow({ token, file }: { token: string; file: SheetFile }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState<string>();

  function open(onReady: (url: string) => void) {
    setError(undefined);
    startTransition(async () => {
      try {
        const result = await getFileLink(token, file.id);
        if (result.url) onReady(result.url);
        else setError(result.error);
      } catch {
        setError("Koneksi terputus. Coba lagi saat jaringan kembali.");
      }
    });
  }

  return (
    <li className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <p className="font-semibold wrap-anywhere">{file.name}</p>
          <p className="text-sm text-ink-soft tabular-nums">{formatBytes(file.sizeBytes)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {file.isImage && !preview && (
            <button type="button" className="button-secondary" disabled={pending} onClick={() => open(setPreview)}>
              Lihat gambar
            </button>
          )}
          <button
            type="button"
            className="button-secondary"
            disabled={pending}
            onClick={() => open((url) => window.location.assign(url))}
          >
            {pending ? "Menyiapkan…" : "Unduh berkas"}
          </button>
        </div>
      </div>
      <p role="alert" className="mt-2 text-sm font-medium text-amber empty:hidden">
        {error}
      </p>
      {preview && (
        // URL bertanda tangan berlaku lima menit, sehingga pengoptimal gambar tidak dapat dipakai.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt={`Pratinjau ${file.name}`}
          referrerPolicy="no-referrer"
          className="mt-4 max-h-[70dvh] w-full rounded-lg border border-line bg-surface object-contain"
          onError={() => {
            setPreview(undefined);
            setError("Gambar tidak dapat ditampilkan. Unduh berkasnya untuk melihat isinya.");
          }}
        />
      )}
    </li>
  );
}

export function ProductFiles({ token, files }: { token: string; files: SheetFile[] }) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {files.map((file) => (
        <FileRow key={file.id} token={token} file={file} />
      ))}
    </ul>
  );
}
