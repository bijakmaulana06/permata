import type { Metadata } from "next";
import type { ReactNode } from "react";

/** Alamat halaman memuat token, jadi tidak boleh terindeks atau bocor lewat Referer. */
export const metadata: Metadata = {
  title: "Lembar validasi produk",
  referrer: "no-referrer",
  robots: { index: false, follow: false, nocache: true },
};

export default function ValidationLayout({ children }: { children: ReactNode }) {
  return children;
}
