"use client";

import { useEffect } from "react";
import { forgetDraft } from "./draft";

/** Setelah terkirim: buang draf lokal dan pindahkan pembaca ke judul tanda terima. */
export function ReceiptFocus({ inviteId, headingId }: { inviteId: string; headingId: string }) {
  useEffect(() => {
    if (!forgetDraft(inviteId)) return;
    window.scrollTo(0, 0);
    document.getElementById(headingId)?.focus();
  }, [inviteId, headingId]);
  return null;
}
