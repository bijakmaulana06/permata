import type { Metadata } from "next";
import type { ReactNode } from "react";
import { LmsShell } from "@/components/lms/shell";
import { getPlatform } from "@/server/edge/platform";
import { requireDeveloperPage } from "./guard";

export const metadata: Metadata = {
  title: { default: "Pengaturan layanan", template: "%s | Developer Permata" },
  robots: { index: false, follow: false },
};

const SERVICES = { href: "/developer", label: "Pengaturan layanan", exact: true };
const DATABASE = { href: "/developer/database", label: "Database" };

export default async function DeveloperLayout({ children }: { children: ReactNode }) {
  const user = await requireDeveloperPage();
  return (
    <LmsShell home="/developer" nav={getPlatform() ? [SERVICES, DATABASE] : [SERVICES]} userName={user.name ?? user.email}>
      {children}
    </LmsShell>
  );
}
