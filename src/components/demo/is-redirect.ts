/**
 * Server Action yang mengalihkan halaman menolak janjinya di sisi klien dengan
 * galat khusus Next.js, padahal perpindahannya sudah berjalan. Itu bukan kegagalan.
 */
export function isRedirect(error: unknown): boolean {
  return (
    error instanceof Error &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}
