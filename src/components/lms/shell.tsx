import Link from "next/link";
import type { ReactNode } from "react";
import { logout } from "@/app/akun/actions";
import { DemoBar } from "@/components/demo/demo-bar";
import { PermataMark } from "@/components/permata/permata-mark";
import { NavLinks, type NavItem } from "./nav-links";

/** Kerangka semua ruang kerja: header tipis, isi langsung ke tugas, native scroll. */
export function LmsShell({
  home,
  nav,
  userName,
  tools,
  children,
}: {
  home: string;
  nav: readonly NavItem[];
  userName: string;
  /** Kendali tambahan di header, misalnya sakelar Mode Hemat Kuota. */
  tools?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh">
      <a href="#isi" className="button-primary fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">
        Langsung ke isi
      </a>
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
          <Link href={home} className="flex min-h-14 items-center gap-2 font-bold">
            <PermataMark /> Permata
          </Link>
          <NavLinks items={nav} />
          <div className="ml-auto flex items-center gap-3">
            {tools}
            <Link href="/akun" className="hidden min-h-11 items-center text-sm font-medium hover:underline sm:flex">
              {userName}
            </Link>
            <form action={logout}>
              <button className="min-h-11 text-sm font-medium text-ink-soft hover:text-ink">Keluar</button>
            </form>
          </div>
        </div>
      </header>
      <main id="isi" className="ruang mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
      <DemoBar />
    </div>
  );
}
