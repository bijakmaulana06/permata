import type { ReactNode } from "react";
import { LmsShell } from "@/components/lms/shell";
import { getLecturer } from "../_lib/context";

export default async function ClassesLayout({ children }: { children: ReactNode }) {
  const user = await getLecturer();
  return (
    <LmsShell home="/dosen/kelas" nav={[{ href: "/dosen/kelas", label: "Kelas" }]} userName={user.name ?? user.email}>
      {children}
    </LmsShell>
  );
}
