import type { ServiceId } from "@/lib/service-settings";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Env } from "@/server/env";
import { createResendMailer, createSmtpTransport, MailError } from "@/server/mail";
import { isStorageEnabled } from "@/server/publik/story-form";
import { createStorage } from "@/server/storage";
import { assertDeveloper } from "./services";

const missing = (message: string) => new AccessError(409, message);

/** Pesan Resend yang sering muncul, beserta langkah perbaikannya. */
export function explainResend(error: MailError): string {
  const text = error.message.toLowerCase();
  if (error.code === "daily_quota_exceeded") return "Jatah harian Resend habis. Terbuka lagi pukul 07.00 WIB.";
  if (error.code === "monthly_quota_exceeded") return "Jatah bulanan Resend habis. Tingkatkan paket di Resend.";
  if (text.includes("api key")) return "Resend menolak kunci API. Buat kunci baru, lalu simpan di sini.";
  if (text.includes("testing emails")) {
    return "Pengirim resend.dev hanya dapat mengirim ke email pemilik akun Resend. Verifikasi domain Anda, lalu ganti pengirimnya.";
  }
  if (text.includes("not verified")) return "Domain pengirim belum diverifikasi di Resend. Periksa catatan DNS domain itu.";
  return `Resend menolak email uji: ${error.message}`;
}

const reason = (error: unknown) => (error instanceof Error ? error.message.slice(0, 200) : "tidak diketahui");

export async function checkService(user: CurrentUser, env: Env, id: ServiceId, fetcher: typeof fetch = fetch) {
  assertDeveloper(user);
  switch (id) {
    case "resend": {
      if (!env.EMAIL_FROM || !env.RESEND_API_KEY) throw missing("Isi pengirim dan kunci API, lalu simpan dulu.");
      try {
        // Hanya ke alamat Developer sendiri, supaya tombol ini tidak dapat dipakai mengirim ke orang lain.
        await createResendMailer({ apiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM })({
          to: user.email,
          subject: "Email uji dari Permata",
          text: "Pengiriman email Permata sudah berfungsi.\n\nTautan masuk, undangan, dan pengingat belajar akan dikirim lewat jalur ini.",
        });
      } catch (error) {
        if (error instanceof MailError) throw new AccessError(422, explainResend(error));
        throw error;
      }
      return `Resend menerima email uji untuk ${user.email}. Periksa kotak masuk dan folder spam.`;
    }
    case "smtp": {
      if (!env.SMTP_HOST && !env.SMTP_URL) throw missing("Isi alamat server SMTP, lalu simpan dulu.");
      try {
        await createSmtpTransport(env).verify();
      } catch (error) {
        throw new AccessError(422, `Server SMTP belum dapat dipakai: ${reason(error)}`);
      }
      return "Server SMTP menerima sambungan dan akun Anda.";
    }
    case "r2": {
      if (!isStorageEnabled(env)) throw missing("Lengkapi keempat isian R2, lalu simpan dulu.");
      try {
        await createStorage(env).check();
      } catch (error) {
        throw new AccessError(422, `R2 belum dapat dibuka: ${reason(error)}`);
      }
      return "Bucket dapat dibuka. Pastikan CORS bucket sudah dipasang agar browser dapat mengunggah.";
    }
    case "turnstile": {
      if (!env.TURNSTILE_SECRET_KEY) throw missing("Isi secret key Turnstile, lalu simpan dulu.");
      let codes: string[];
      try {
        const response = await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
          method: "POST",
          body: new URLSearchParams({ secret: env.TURNSTILE_SECRET_KEY, response: "uji-kunci" }),
          signal: AbortSignal.timeout(8000),
        });
        codes = ((await response.json()) as { "error-codes"?: string[] })["error-codes"] ?? [];
      } catch {
        throw new AccessError(422, "Cloudflare tidak dapat dihubungi. Coba lagi sebentar lagi.");
      }
      if (codes.some((code) => code.endsWith("-input-secret"))) {
        throw new AccessError(422, "Cloudflare menolak secret key Turnstile.");
      }
      return "Secret key dikenali Cloudflare. Site key terlihat hasilnya di formulir Cerita Penerapan.";
    }
    case "google":
      throw missing("Uji dengan menekan tombol Google di halaman masuk.");
  }
}
