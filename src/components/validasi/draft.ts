import { z } from "zod";

const draftSchema = z.object({
  scores: z.record(z.string(), z.number().int().min(1).max(4)),
  suggestions: z.record(z.string(), z.string()),
  hasHazard: z.boolean(),
  hazardNote: z.string(),
});
export type Draft = z.infer<typeof draftSchema>;

export const EMPTY_DRAFT: Draft = { scores: {}, suggestions: {}, hasHazard: false, hazardNote: "" };

// Kunci memakai id undangan, bukan token, agar tautan rahasia tidak tersimpan di browser.
const keyOf = (inviteId: string) => `permata:validasi:${inviteId}`;

/** Peramban dalam mode privat dapat menolak penyimpanan, jadi semua akses dijaga. */
export function loadDraft(inviteId: string): Draft {
  try {
    const parsed = draftSchema.safeParse(JSON.parse(localStorage.getItem(keyOf(inviteId)) ?? "null"));
    return parsed.success ? parsed.data : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

export function saveDraft(inviteId: string, draft: Draft): boolean {
  try {
    localStorage.setItem(keyOf(inviteId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

/** Mengembalikan benar bila memang ada draf yang dihapus. */
export function forgetDraft(inviteId: string): boolean {
  try {
    const existed = localStorage.getItem(keyOf(inviteId)) !== null;
    localStorage.removeItem(keyOf(inviteId));
    return existed;
  } catch {
    return false;
  }
}
