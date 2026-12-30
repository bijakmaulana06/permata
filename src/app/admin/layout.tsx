import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LmsShell } from "@/components/lms/shell";
import { requireCoordinatorPage } from "./guard";

export const metadata: Metadata = {
  title: { default: "Koordinator", template: "%s | Koordinator Permata" },
  robots: { index: false, follow: false },
};

const NAV = [
  { href: "/admin/cerita", label: "Cerita Penerapan" },
  { href: "/admin/rubrik", label: "Rubrik" },
  { href: "/admin/pengguna", label: "Pengguna" },
  { href: "/dosen", label: "Ruang Dosen" },
];

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireCoordinatorPage();
  return (
    <LmsShell home="/admin/cerita" nav={NAV} userName={user.name ?? user.email}>
      {children}
    </LmsShell>
  );
}
