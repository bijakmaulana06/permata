import { partCount, partLength } from "@/lib/upload-plan";

/** Yang diperlukan pengunggah dari server. Di browser: rute `/api/uploads`. */
export interface UploadApi {
  start(input: { workId: string; fileName: string; contentType: string; sizeBytes: number }): Promise<{ id: string; partSize: number }>;
  state(id: string): Promise<{ sizeBytes: number; partSize: number; missingParts: number[] }>;
  sign(id: string, partNumbers: number[]): Promise<{ parts: { partNumber: number; length: number; url: string }[] }>;
  complete(id: string): Promise<unknown>;
}
/** Mengirim satu bagian. Harus gagal dengan `signal.reason` bila dibatalkan. */
export type PutPart = (url: string, body: Blob, onProgress: (bytes: number) => void, signal: AbortSignal) => Promise<void>;

export type UploadStatus = "UPLOADING" | "PAUSED" | "FINISHING" | "DONE" | "FAILED";
export interface UploadSnapshot {
  id: string | null;
  fileName: string;
  sizeBytes: number;
  sentBytes: number;
  status: UploadStatus;
  error: string | null;
}

const PARALLEL = 3;
const TRIES = 4;

/** Galat 4xx tidak ada gunanya diulang. */
export class PermanentError extends Error {}

/**
 * Unggahan multipart yang dapat dijeda. Server selalu menjadi sumber kebenaran
 * tentang bagian yang sudah masuk, sehingga melanjutkan setelah halaman dimuat
 * ulang cukup dengan memilih berkas yang sama.
 */
export class Uploader {
  private control: AbortController | null = null;
  private done = new Map<number, number>();
  private live = new Map<number, number>();
  private snapshot: UploadSnapshot;

  constructor(
    private readonly file: File,
    private readonly api: UploadApi,
    private readonly put: PutPart,
    private readonly onChange: (snapshot: UploadSnapshot) => void,
    private readonly wait: (ms: number) => Promise<void> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    id: string | null = null,
  ) {
    this.snapshot = { id, fileName: file.name, sizeBytes: file.size, sentBytes: 0, status: "PAUSED", error: null };
  }

  private update(patch: Partial<UploadSnapshot>) {
    const sum = (map: Map<number, number>) => [...map.values()].reduce((total, bytes) => total + bytes, 0);
    this.snapshot = { ...this.snapshot, ...patch, sentBytes: Math.min(this.file.size, sum(this.done) + sum(this.live)) };
    this.onChange(this.snapshot);
  }

  pause() {
    this.control?.abort(new Error("Dijeda"));
  }

  /** Mulai baru atau lanjutkan. Dipakai juga untuk tombol "Lanjutkan" setelah galat. */
  async run(workId: string): Promise<void> {
    if (this.control) return;
    const control = new AbortController();
    this.control = control;
    this.update({ status: "UPLOADING", error: null });
    try {
      let id = this.snapshot.id;
      if (!id) {
        ({ id } = await this.api.start({
          workId,
          fileName: this.file.name,
          contentType: this.file.type || "application/octet-stream",
          sizeBytes: this.file.size,
        }));
        this.update({ id });
      }
      const state = await this.api.state(id);
      if (state.sizeBytes !== this.file.size) {
        throw new PermanentError("Ukuran berkas ini berbeda dari unggahan sebelumnya. Pilih berkas yang sama.");
      }
      const { partSize } = state;
      this.live.clear();
      this.done = new Map(
        Array.from({ length: partCount(this.file.size, partSize) }, (_, i) => i + 1)
          .filter((n) => !state.missingParts.includes(n))
          .map((n) => [n, partLength(n, this.file.size, partSize)]),
      );
      this.update({});

      const queue = [...state.missingParts];
      const worker = async () => {
        for (let part = queue.shift(); part !== undefined; part = queue.shift()) {
          await this.sendPart(id, part, partSize, control.signal);
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
      control.signal.throwIfAborted();
      this.update({ status: "FINISHING" });
      await this.api.complete(id);
      this.update({ status: "DONE" });
    } catch (error) {
      const wasPaused = control.signal.aborted;
      // Hentikan bagian lain yang masih berjalan.
      control.abort(error);
      this.live.clear();
      this.update(
        wasPaused
          ? { status: "PAUSED" }
          : { status: "FAILED", error: error instanceof Error ? error.message : "Unggahan terhenti." },
      );
    } finally {
      this.control = null;
    }
  }

  private async sendPart(id: string, partNumber: number, partSize: number, signal: AbortSignal) {
    const from = (partNumber - 1) * partSize;
    const body = this.file.slice(from, from + partLength(partNumber, this.file.size, partSize));
    for (let attempt = 1; ; attempt += 1) {
      signal.throwIfAborted();
      try {
        // Alamat bertanda tangan diminta sesaat sebelum dipakai, jadi tidak kedaluwarsa di antrean.
        const { parts } = await this.api.sign(id, [partNumber]);
        await this.put(
          parts[0].url,
          body,
          (bytes) => {
            if (signal.aborted) return;
            this.live.set(partNumber, bytes);
            this.update({});
          },
          signal,
        );
        this.live.delete(partNumber);
        this.done.set(partNumber, body.size);
        this.update({});
        return;
      } catch (error) {
        this.live.delete(partNumber);
        if (signal.aborted || error instanceof PermanentError || attempt >= TRIES) throw error;
        await this.wait(1000 * 2 ** (attempt - 1));
      }
    }
  }
}

// ───────────────────────── Adaptor browser ─────────────────────────

async function call<T>(url: string, method: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error("Koneksi terputus. Periksa jaringan, lalu lanjutkan.");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (response.ok) return data;
  const message = data.error ?? "Server belum menjawab. Coba lanjutkan sebentar lagi.";
  throw response.status < 500 ? new PermanentError(message) : new Error(message);
}

export const browserApi: UploadApi & { cancel(id: string): Promise<unknown> } = {
  start: (input) => call("/api/uploads", "POST", input),
  state: (id) => call(`/api/uploads/${id}`, "GET"),
  sign: (id, partNumbers) => call(`/api/uploads/${id}/parts`, "POST", { partNumbers }),
  complete: (id) => call(`/api/uploads/${id}/complete`, "POST"),
  cancel: (id) => call(`/api/uploads/${id}`, "DELETE"),
};

/** XHR, karena `fetch` belum melaporkan kemajuan kirim. */
export const browserPut: PutPart = (url, body, onProgress, signal) =>
  new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    signal.addEventListener("abort", abort, { once: true });
    request.open("PUT", url);
    request.upload.onprogress = (event) => onProgress(event.loaded);
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error("Penyimpanan menolak satu bagian berkas. Coba lanjutkan."));
    request.onerror = () => reject(new Error("Koneksi terputus. Bagian yang sudah terkirim tetap tersimpan."));
    request.onabort = () => reject(signal.reason);
    request.onloadend = () => signal.removeEventListener("abort", abort);
    request.send(body);
  });
