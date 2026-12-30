import { z } from "zod";

/** Variabel kosong di `.env` diperlakukan sama dengan tidak diisi. */
const optional = z.preprocess((value) => (value === "" ? undefined : value), z.string().optional());

/** Vercel memberi tahu alamat utama web, jadi `APP_URL` hanya perlu diisi untuk domain sendiri. */
const vercelUrl = () => {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}` : "http://localhost:3000";
};

const schema = z.object({
  APP_URL: z.preprocess((value) => value || vercelUrl(), z.url()),
  CRON_SECRET: optional,
  AUTH_GOOGLE_ID: optional,
  AUTH_GOOGLE_SECRET: optional,
  EMAIL_FROM: optional,
  RESEND_API_KEY: optional,
  SMTP_URL: optional,
  SMTP_HOST: optional,
  SMTP_PORT: optional,
  SMTP_USER: optional,
  SMTP_PASSWORD: optional,
  R2_ENDPOINT: optional,
  R2_ACCESS_KEY_ID: optional,
  R2_SECRET_ACCESS_KEY: optional,
  R2_BUCKET: optional,
  TURNSTILE_SECRET_KEY: optional,
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: optional,
});

export type Env = z.infer<typeof schema>;

/**
 * Isi `.env` saja, dibaca saat dipakai sehingga `next build` tidak memerlukan rahasia.
 * Untuk layanan luar, pakai `getSettings` yang juga membaca halaman Developer.
 */
export function getEnv(): Env {
  return schema.parse(process.env);
}

/** Mode Demo menyala kecuali dimatikan dengan DEMO_MODE=off. */
export const isDemoEnabled = () => process.env.DEMO_MODE !== "off";

export function isGoogleEnabled(env: Env) {
  return Boolean(env.AUTH_GOOGLE_ID && env.AUTH_GOOGLE_SECRET);
}

/** Resend didahulukan. SMTP dipakai hanya bila kunci Resend kosong. */
export function emailChannel(env: Env): "RESEND" | "SMTP" | null {
  if (!env.EMAIL_FROM) return null;
  if (env.RESEND_API_KEY) return "RESEND";
  return env.SMTP_HOST || env.SMTP_URL ? "SMTP" : null;
}

export const isEmailEnabled = (env: Env) => emailChannel(env) !== null;
