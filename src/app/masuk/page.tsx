import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { homePathFor } from "@/lib/home-path";
import { getCurrentUser } from "@/server/session";
import { isDemoEnabled, isEmailEnabled, isGoogleEnabled } from "@/server/env";
import { getSettings } from "@/server/settings";
import { LoginForms } from "./login-forms";

export const metadata: Metadata = { title: "Masuk" };

const ERRORS: Record<string, string> = {
  OAuthAccountNotLinked: "Email ini sudah terdaftar dengan cara masuk lain. Gunakan kata sandi atau tautan email.",
  Verification: "Tautan sudah dipakai atau kedaluwarsa. Minta tautan baru di bawah ini.",
  AccessDenied: "Permintaan masuk ditolak. Tunggu beberapa menit, lalu coba lagi.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; error?: string; siap?: string }>;
}) {
  const user = await getCurrentUser();
  if (user) redirect(homePathFor(user.role));
  const { type, error, siap } = await searchParams;
  const settings = await getSettings();

  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 py-12 sm:py-20">
      <Link href="/" className="text-lg font-bold">
        Permata
      </Link>
      <h1 className="mt-10 text-3xl font-bold tracking-tight">Masuk ruang belajar</h1>
      <p className="mt-3 mb-8 text-ink-soft">
        Untuk mahasiswa dan dosen. Guru mitra cukup membuka tautan undangan dari dosen.
      </p>
      {siap && (
        <p role="status" className="mb-8 rounded-lg border border-emerald bg-surface p-4">
          Akun Developer sudah dibuat. Masuk dengan email dan kata sandi yang baru Anda isi.
        </p>
      )}
      {type === "email" && (
        <p role="status" className="mb-8 rounded-lg border border-emerald bg-surface p-4">
          Tautan masuk sudah dikirim. Periksa email Anda dalam 15 menit ke depan.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-8 rounded-lg border border-amber bg-surface p-4">
          {ERRORS[error] ?? "Proses masuk belum berhasil. Silakan coba lagi."}
        </p>
      )}
      <LoginForms google={isGoogleEnabled(settings)} email={isEmailEnabled(settings)} />
      {isDemoEnabled() && (
        <p className="mt-10 border-t border-line pt-6 text-ink-soft">
          Ingin mencoba dulu?{" "}
          <Link href="/demo" className="font-semibold text-ink underline underline-offset-4">
            Buka Mode Demo
          </Link>
        </p>
      )}
    </main>
  );
}
