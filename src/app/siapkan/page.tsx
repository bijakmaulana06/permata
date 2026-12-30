import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { SetupForm } from "@/components/developer/setup-form";
import { getDb } from "@/server/db";
import { isSetupOpen } from "@/server/setup";

export const metadata: Metadata = { title: "Penyiapan pertama", robots: { index: false, follow: false } };

export default async function SetupPage() {
  await connection();
  if (!(await isSetupOpen(getDb()))) notFound();
  return (
    <main className="mx-auto min-h-dvh max-w-md px-5 py-12 sm:py-20">
      <Link href="/" className="text-lg font-bold">
        Permata
      </Link>
      <h1 className="mt-10 text-3xl font-bold tracking-tight">Penyiapan pertama</h1>
      <p className="mt-3 mb-8 text-ink-soft">
        Buat akun Developer untuk mengatur layanan dan database. Halaman ini tertutup setelah akun dibuat.
      </p>
      <SetupForm />
    </main>
  );
}
