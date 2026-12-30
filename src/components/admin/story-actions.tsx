"use client";

import { useId, useState, useTransition } from "react";
import { decideStory, getAttachmentLink } from "@/app/admin/cerita/actions";
import type { StoryStatus } from "@/generated/prisma/enums";
import type { ActionState } from "@/server/action";

const OFFLINE = "Koneksi terputus. Coba lagi saat jaringan kembali.";

export function StoryActions({ storyId, status }: { storyId: string; status: StoryStatus }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const noteId = useId();

  function decide(decision: "APPROVE" | "REJECT" | "UNPUBLISH") {
    if (decision === "REJECT" && note.trim() === "") return setError("Tulis alasan penolakan terlebih dahulu.");
    setError(undefined);
    startTransition(async () => {
      const state: ActionState = await decideStory({ storyId, decision, note }).catch(() => ({ error: OFFLINE }));
      setError(state.error);
    });
  }

  return (
    <div className="grid gap-3">
      {rejecting ? (
        <div className="grid gap-3">
          <label htmlFor={noteId} className="font-semibold">
            Alasan penolakan
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={1000}
            autoFocus
            value={note}
            onChange={(event) => setNote(event.target.value)}
            className="field py-3"
          />
          <div className="flex flex-wrap gap-3">
            <button type="button" className="button-primary" disabled={pending} onClick={() => decide("REJECT")}>
              {pending ? "Menolak…" : "Tolak dengan catatan"}
            </button>
            <button type="button" className="button-secondary" disabled={pending} onClick={() => setRejecting(false)}>
              Batal
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          {status === "APPROVED" ? (
            <button type="button" className="button-secondary" disabled={pending} onClick={() => decide("UNPUBLISH")}>
              {pending ? "Menarik…" : "Tarik dari website"}
            </button>
          ) : (
            <button type="button" className="button-primary" disabled={pending} onClick={() => decide("APPROVE")}>
              {pending ? "Menyetujui…" : "Setujui dan tampilkan"}
            </button>
          )}
          {status === "PENDING" && (
            <button type="button" className="button-secondary" disabled={pending} onClick={() => setRejecting(true)}>
              Tolak
            </button>
          )}
        </div>
      )}
      <p role="alert" className="font-medium text-amber empty:hidden">
        {error}
      </p>
    </div>
  );
}

export function AttachmentButton({ storyId, name }: { storyId: string; name: string }) {
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function open() {
    setError(undefined);
    startTransition(async () => {
      const result: ActionState & { url?: string } = await getAttachmentLink(storyId).catch(() => ({ error: OFFLINE }));
      if (result.url) window.location.assign(result.url);
      else setError(result.error);
    });
  }

  return (
    <div>
      <button
        type="button"
        disabled={pending}
        onClick={open}
        className="min-h-11 text-left font-semibold wrap-anywhere text-emerald underline underline-offset-4"
      >
        {pending ? "Menyiapkan…" : `Unduh ${name}`}
      </button>
      <p role="alert" className="text-sm font-medium text-amber empty:hidden">
        {error}
      </p>
    </div>
  );
}
