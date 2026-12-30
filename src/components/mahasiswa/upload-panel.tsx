"use client";

import { useRouter } from "next/navigation";
import { demoFileAction } from "@/app/mahasiswa/actions";
import { useEffect, useRef, useState } from "react";
import { MAX_PRODUCT_BYTES } from "@/lib/upload-plan";
import type { WorkView } from "@/server/student/team";
import { fileSize, shortWhen } from "./format";
import { ErrorText, Status } from "./ui";
import { useAction } from "./use-action";
import { browserApi, browserPut, Uploader, type UploadSnapshot } from "./uploader";

type FileRow = WorkView["files"][number];

export function UploadPanel({ work, isStorageReady, isDemo }: { work: WorkView; isStorageReady: boolean; isDemo: boolean }) {
  const router = useRouter();
  const [uploads, setUploads] = useState<{ key: string; snapshot: UploadSnapshot }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(new Map<string, Uploader>());
  const picker = useRef<HTMLInputElement>(null);
  /** Unggahan lama yang sedang dicarikan berkasnya. */
  const resuming = useRef<FileRow | null>(null);

  const isBusy = uploads.some((item) => item.snapshot.status === "UPLOADING" || item.snapshot.status === "FINISHING");
  useEffect(() => {
    if (!isBusy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isBusy]);
  // Meninggalkan halaman menjeda unggahan; bagian yang sudah terkirim tetap tersimpan.
  useEffect(() => {
    const active = running.current;
    return () => active.forEach((uploader) => uploader.pause());
  }, []);

  function begin(file: File) {
    const previous = resuming.current;
    resuming.current = null;
    setError(null);
    if (previous && (file.name !== previous.fileName || file.size !== previous.sizeBytes)) {
      return setError(`Pilih berkas yang sama, yaitu ${previous.fileName} (${fileSize(previous.sizeBytes)}).`);
    }
    if (file.size === 0) return setError("Berkas ini kosong. Pilih berkas lain.");
    if (file.size > MAX_PRODUCT_BYTES) return setError(`Ukuran berkas ${fileSize(file.size)}. Batasnya 200 MB per berkas.`);

    const key = previous?.id ?? crypto.randomUUID();
    const uploader = new Uploader(
      file,
      browserApi,
      browserPut,
      (snapshot) => {
        if (snapshot.status === "DONE") {
          running.current.delete(key);
          setUploads((list) => list.filter((item) => item.key !== key));
          router.refresh();
          return;
        }
        setUploads((list) =>
          list.some((item) => item.key === key)
            ? list.map((item) => (item.key === key ? { key, snapshot } : item))
            : [...list, { key, snapshot }],
        );
      },
      undefined,
      previous?.id ?? null,
    );
    running.current.set(key, uploader);
    void uploader.run(work.id);
  }

  async function cancel(id: string | null, key?: string) {
    setError(null);
    if (key) {
      running.current.get(key)?.pause();
      running.current.delete(key);
    }
    try {
      if (id) await browserApi.cancel(id);
      if (key) setUploads((list) => list.filter((item) => item.key !== key));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unggahan belum dapat dibatalkan.");
    }
  }

  const activeIds = new Set(uploads.map((item) => item.snapshot.id));
  const ready = work.files.filter((file) => file.isReady);
  const pending = work.files.filter((file) => !file.isReady && !activeIds.has(file.id));

  return (
    <div>
      {ready.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {ready.map((file) => (
            <li key={file.id} className="flex flex-wrap items-center gap-x-6 gap-y-1 py-3">
              <span className="min-w-0 flex-1 basis-60">
                <span className="block font-semibold break-words">{file.fileName}</span>
                <span className="text-sm text-ink-soft">
                  {fileSize(file.sizeBytes)}
                  {file.uploader && `, ${file.uploader}`}
                  {file.completedAt && `, ${shortWhen(file.completedAt)}`}
                </span>
              </span>
              <a href={`/api/uploads/${file.id}/download`} className="flex min-h-11 items-center font-semibold text-emerald underline underline-offset-4">
                Unduh
              </a>
            </li>
          ))}
        </ul>
      )}
      {ready.length === 0 && uploads.length === 0 && pending.length === 0 && <p className="text-ink-soft">Belum ada berkas.</p>}

      {uploads.map(({ key, snapshot }) => {
        const percent = Math.floor((snapshot.sentBytes / snapshot.sizeBytes) * 100);
        return (
          <div key={key} className="mt-4 border-l-2 border-sapphire pl-4">
            <p className="font-semibold break-words">{snapshot.fileName}</p>
            <div role="progressbar" aria-label={`Unggahan ${snapshot.fileName}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="mt-2 h-2 overflow-hidden rounded-full bg-line">
              <div className="h-full origin-left bg-sapphire transition-transform duration-200" style={{ transform: `scaleX(${percent / 100})` }} />
            </div>
            <p className="mt-2 text-sm tabular-nums">
              {snapshot.status === "FINISHING"
                ? "Menyatukan berkas…"
                : `${percent}%, ${fileSize(snapshot.sentBytes)} dari ${fileSize(snapshot.sizeBytes)}${snapshot.status === "PAUSED" ? ", dijeda" : ""}`}
            </p>
            <ErrorText>{snapshot.error}</ErrorText>
            <div className="mt-2 flex flex-wrap gap-3">
              {snapshot.status === "UPLOADING" ? (
                <button className="button-secondary" onClick={() => running.current.get(key)?.pause()}>
                  Jeda unggahan
                </button>
              ) : (
                snapshot.status !== "FINISHING" && (
                  <button className="button-secondary" onClick={() => void running.current.get(key)?.run(work.id)}>
                    Lanjutkan unggahan
                  </button>
                )
              )}
              {snapshot.status !== "FINISHING" && (
                <button className="min-h-11 px-2 font-semibold text-ink-soft underline underline-offset-4" onClick={() => void cancel(snapshot.id, key)}>
                  Batalkan
                </button>
              )}
            </div>
          </div>
        );
      })}

      {pending.map((file) => (
        <div key={file.id} className="mt-4 border-l-2 border-amber pl-4">
          <p className="font-semibold break-words">{file.fileName}</p>
          <p className="text-sm text-ink-soft">
            {fileSize(file.sizeBytes)}, belum selesai diunggah{file.uploader ? ` oleh ${file.uploader}` : ""}. Pilih berkas yang sama untuk
            melanjutkan dari bagian terakhir.
          </p>
          {work.isEditable && !isDemo && (
            <div className="mt-2 flex flex-wrap gap-3">
              <button
                className="button-secondary"
                disabled={!isStorageReady}
                onClick={() => {
                  resuming.current = file;
                  picker.current?.click();
                }}
              >
                Pilih berkas dan lanjutkan
              </button>
              <button className="min-h-11 px-2 font-semibold text-ink-soft underline underline-offset-4" onClick={() => void cancel(file.id)}>
                Batalkan
              </button>
            </div>
          )}
        </div>
      ))}

      <div className="mt-4" aria-live="polite">
        <ErrorText>{error}</ErrorText>
      </div>
      {work.isEditable &&
        (isDemo ? (
          ready.length === 0 && <DemoFile workId={work.id} />
        ) : isStorageReady ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              className="button-secondary"
              onClick={() => {
                resuming.current = null;
                picker.current?.click();
              }}
            >
              Pilih berkas draf atau produk
            </button>
            <span className="text-sm text-ink-soft">Paling besar 200 MB per berkas. Unggahan dapat dijeda.</span>
          </div>
        ) : (
          <div className="mt-4 border-l-2 border-amber pl-4">
            <Status tone="attention">Unggah berkas belum tersedia</Status>
            <p className="mt-1 max-w-[60ch] text-ink-soft">
              Penyimpanan berkas belum diatur di server ini. Hubungi Dosen Koordinator. Sementara itu, tautan luar di bawah tetap dapat
              disimpan, tetapi belum menggantikan berkas produk.
            </p>
          </div>
        ))}
      <input
        ref={picker}
        type="file"
        aria-label="Berkas draf atau produk"
        tabIndex={-1}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) begin(file);
        }}
      />
    </div>
  );
}

/** Mode Demo tidak menerima berkas dari perangkat. */
function DemoFile({ workId }: { workId: string }) {
  const { run, isPending, error } = useAction();
  return (
    <div className="mt-4">
      <button className="button-secondary" disabled={isPending} onClick={() => run(() => demoFileAction(workId))}>
        {isPending ? "Memasang…" : "Pakai berkas contoh"}
      </button>
      <p className="mt-2 max-w-[60ch] text-ink-soft">
        Mode Demo tidak menerima berkas dari perangkat Anda. Berkas contoh cukup untuk mencoba Kirim Tahap.
      </p>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
