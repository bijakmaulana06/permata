import { z } from "zod";

/** Isian yang dapat diatur Developer dari browser. Kunci dasar server tetap di `.env`. */
export interface SettingField {
  key: SettingKey;
  label: string;
  hint?: string;
  placeholder?: string;
  /** Rahasia hanya dapat ditulis. Nilainya tidak pernah dikirim kembali ke browser. */
  secret?: boolean;
  check: z.ZodType<string>;
}

export const SETTING_KEYS = [
  "EMAIL_FROM",
  "RESEND_API_KEY",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "AUTH_GOOGLE_ID",
  "AUTH_GOOGLE_SECRET",
  "R2_ENDPOINT",
  "R2_BUCKET",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "NEXT_PUBLIC_TURNSTILE_SITE_KEY",
  "TURNSTILE_SECRET_KEY",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export const SERVICE_IDS = ["resend", "smtp", "google", "r2", "turnstile"] as const;
export type ServiceId = (typeof SERVICE_IDS)[number];

export interface Service {
  id: ServiceId;
  title: string;
  purpose: string;
  link?: { href: string; label: string };
  testLabel?: string;
  fields: SettingField[];
}

/** Satu baris tanpa spasi atau karakter kendali, supaya hasil salin-tempel yang rusak ketahuan. */
const token = (message: string) => z.string().max(500, message).regex(/^[\x21-\x7e]+$/, message);

const SENDER = /^(?:[^<>"\r\n]{1,80}\s)?<([^<>\s]+)>$/;
const sender = z
  .string()
  .max(254)
  .refine(
    (value) => z.email().safeParse(SENDER.exec(value)?.[1] ?? value).success,
    "Pengirim ditulis seperti ini: Permata <halo@mail.contoh.ac.id>",
  );

export const SERVICES: readonly Service[] = [
  {
    id: "resend",
    title: "Resend",
    purpose: "Layanan utama untuk tautan masuk, undangan, dan pengingat belajar.",
    link: { href: "https://resend.com/api-keys", label: "Buka kunci API Resend" },
    testLabel: "Kirim email uji",
    fields: [
      {
        key: "EMAIL_FROM",
        label: "Pengirim",
        hint: "Alamatnya harus memakai domain yang sudah diverifikasi di Resend. Dipakai juga oleh SMTP.",
        placeholder: "Permata <halo@mail.contoh.ac.id>",
        check: sender,
      },
      {
        key: "RESEND_API_KEY",
        label: "Kunci API",
        hint: "Buat kunci dengan izin Sending access untuk domain itu saja.",
        placeholder: "re_",
        secret: true,
        check: token("Kunci API Resend diawali re_ dan tidak memuat spasi.").regex(
          /^re_/,
          "Kunci API Resend diawali re_ dan tidak memuat spasi.",
        ),
      },
    ],
  },
  {
    id: "smtp",
    title: "Server SMTP",
    purpose: "Cadangan. Dipakai hanya bila kunci API Resend kosong.",
    testLabel: "Uji sambungan SMTP",
    fields: [
      {
        key: "SMTP_HOST",
        label: "Alamat server",
        placeholder: "smtp.contoh.ac.id",
        check: z.string().max(253).regex(/^[a-z0-9.-]+$/i, "Alamat server hanya memuat huruf, angka, titik, dan tanda hubung."),
      },
      {
        key: "SMTP_PORT",
        label: "Port",
        hint: "465 atau 587. Sambungan selalu terenkripsi.",
        placeholder: "465",
        check: z
          .string()
          .regex(/^\d{1,5}$/, "Port berupa angka.")
          .refine((value) => Number(value) > 0 && Number(value) < 65_536, "Port berada di antara 1 dan 65535."),
      },
      { key: "SMTP_USER", label: "Nama pengguna", check: z.string().max(254) },
      { key: "SMTP_PASSWORD", label: "Kata sandi SMTP", secret: true, check: z.string().max(500) },
    ],
  },
  {
    id: "google",
    title: "Masuk dengan Google",
    purpose: "Menampilkan tombol Google di halaman masuk.",
    link: { href: "https://console.cloud.google.com/apis/credentials", label: "Buka kredensial Google Cloud" },
    fields: [
      {
        key: "AUTH_GOOGLE_ID",
        label: "Client ID",
        placeholder: "….apps.googleusercontent.com",
        check: token("Client ID tidak memuat spasi.").endsWith(
          ".apps.googleusercontent.com",
          "Client ID berakhiran .apps.googleusercontent.com",
        ),
      },
      { key: "AUTH_GOOGLE_SECRET", label: "Client secret", secret: true, check: token("Client secret tidak memuat spasi.") },
    ],
  },
  {
    id: "r2",
    title: "Cloudflare R2",
    purpose: "Menyimpan berkas produk tim dan lampiran cerita.",
    link: { href: "https://dash.cloudflare.com/?to=/:account/r2/overview", label: "Buka R2 di Cloudflare" },
    testLabel: "Uji penyimpanan",
    fields: [
      {
        key: "R2_ENDPOINT",
        label: "Alamat endpoint",
        placeholder: "https://ID_AKUN.r2.cloudflarestorage.com",
        check: z.url({ protocol: /^https$/, error: "Alamat endpoint diawali https://" }).max(300),
      },
      { key: "R2_BUCKET", label: "Nama bucket", check: token("Nama bucket tidak memuat spasi.") },
      { key: "R2_ACCESS_KEY_ID", label: "Access key ID", check: token("Access key ID tidak memuat spasi.") },
      {
        key: "R2_SECRET_ACCESS_KEY",
        label: "Secret access key",
        hint: "Beri izin baca dan tulis objek untuk bucket itu saja.",
        secret: true,
        check: token("Secret access key tidak memuat spasi."),
      },
    ],
  },
  {
    id: "turnstile",
    title: "Cloudflare Turnstile",
    purpose: "Menahan robot di formulir Cerita Penerapan. Tanpa ini, formulir tertutup di server produksi.",
    link: { href: "https://dash.cloudflare.com/?to=/:account/turnstile", label: "Buka Turnstile di Cloudflare" },
    testLabel: "Uji kunci rahasia",
    fields: [
      { key: "NEXT_PUBLIC_TURNSTILE_SITE_KEY", label: "Site key", check: token("Site key tidak memuat spasi.") },
      { key: "TURNSTILE_SECRET_KEY", label: "Secret key", secret: true, check: token("Secret key tidak memuat spasi.") },
    ],
  },
];

export const getService = (id: ServiceId) => SERVICES.find((service) => service.id === id)!;
