import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { Resend } from "resend";
import { mailHtml } from "@/lib/mail-html";
import { emailChannel, type Env } from "./env";
import { getSettings } from "./settings";

export interface Mail {
  to: string;
  subject: string;
  text: string;
  /** Sama untuk setiap percobaan ulang surat yang sama, supaya penerima tidak mendapat dua. */
  idempotencyKey?: string;
}
export type SendMail = (mail: Mail) => Promise<void>;

export class MailError extends Error {
  constructor(
    message: string,
    readonly code: string,
    /** Diisi bila jatah kirim habis: waktu jatah itu terbuka lagi. */
    readonly retryAt?: Date,
  ) {
    super(message);
  }
}

const RETRIES = 3;
const MAX_WAIT = 10_000;
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Kuota harian Resend terbuka lagi pukul 00.00 UTC. Diberi jeda lima menit. */
export function quotaReset(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 5));
}

export function createResendMailer(
  { apiKey, from }: { apiKey: string; from: string },
  { baseUrl, wait = pause }: { baseUrl?: string; wait?: (ms: number) => Promise<void> } = {},
): SendMail {
  const client = new Resend(apiKey, baseUrl ? { baseUrl } : undefined);
  return async ({ idempotencyKey = randomUUID(), ...mail }) => {
    for (let attempt = 1; ; attempt += 1) {
      const { error, headers } = await client.emails.send(
        { from, ...mail, html: mailHtml(mail) },
        { idempotencyKey },
      );
      if (!error) return;
      const { name, message, statusCode } = error;
      if (name === "daily_quota_exceeded" || name === "monthly_quota_exceeded") {
        throw new MailError(message, name, quotaReset(new Date()));
      }
      // Status kosong berarti jaringan terputus. Galat 4xx lain tidak akan sembuh bila diulang.
      const isTemporary =
        statusCode === null || statusCode >= 500 || statusCode === 429 || name === "concurrent_idempotent_requests";
      if (!isTemporary || attempt >= RETRIES) throw new MailError(message, name);
      const asked = Number(headers?.["retry-after"]) * 1000;
      await wait(Math.min(asked > 0 ? asked : 500 * 2 ** (attempt - 1), MAX_WAIT));
    }
  };
}

const TIMEOUTS = { connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 };

export function createSmtpTransport(env: Env) {
  if (!env.SMTP_HOST) {
    if (!env.SMTP_URL) throw new MailError("Server SMTP belum diatur.", "not_configured");
    return nodemailer.createTransport({ url: env.SMTP_URL, ...TIMEOUTS });
  }
  const port = Number(env.SMTP_PORT ?? 465);
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    requireTLS: port !== 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD ?? "" } : undefined,
    ...TIMEOUTS,
  });
}

export function createMailer(env: Env): SendMail | null {
  const channel = emailChannel(env);
  const from = env.EMAIL_FROM;
  if (!channel || !from) return null;
  if (channel === "RESEND") return createResendMailer({ apiKey: env.RESEND_API_KEY!, from });
  const transport = createSmtpTransport(env);
  return async ({ to, subject, text }) => {
    await transport.sendMail({ from, to, subject, text, html: mailHtml({ subject, text }) });
  };
}

/** Null bila email belum diatur. Pemanggil tetap mengirim notifikasi in-app. */
export async function getMailer(): Promise<SendMail | null> {
  return createMailer(await getSettings());
}
