import type { Env } from "@/server/env";

const VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * TURNSTILE  = pemeriksaan aktif.
 * OPEN       = kunci belum diatur, hanya dibolehkan di luar produksi.
 * UNAVAILABLE = kunci belum diatur di produksi, formulir ditutup.
 */
export type StoryFormMode = { kind: "TURNSTILE"; siteKey: string } | { kind: "OPEN" } | { kind: "UNAVAILABLE" };

type TurnstileEnv = Pick<Env, "TURNSTILE_SECRET_KEY" | "NEXT_PUBLIC_TURNSTILE_SITE_KEY">;

export function storyFormMode(env: TurnstileEnv, nodeEnv: string | undefined): StoryFormMode {
  if (env.TURNSTILE_SECRET_KEY && env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
    return { kind: "TURNSTILE", siteKey: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY };
  }
  return nodeEnv === "production" ? { kind: "UNAVAILABLE" } : { kind: "OPEN" };
}

/** Gagal tertutup: gangguan jaringan atau jawaban aneh dianggap belum terverifikasi. */
export async function verifyTurnstile(secret: string, token: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!token) return false;
  try {
    const response = await fetcher(VERIFY_URL, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });
    const result = (await response.json()) as { success?: unknown };
    return response.ok && result.success === true;
  } catch {
    return false;
  }
}

export function isStorageEnabled(
  env: Pick<Env, "R2_ENDPOINT" | "R2_ACCESS_KEY_ID" | "R2_SECRET_ACCESS_KEY" | "R2_BUCKET">,
): boolean {
  return Boolean(env.R2_ENDPOINT && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET);
}
