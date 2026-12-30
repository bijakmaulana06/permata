"use client";

import Link from "next/link";
import { Dialog } from "radix-ui";
import { useState } from "react";
import { PermataMark } from "@/components/permata/permata-mark";
import { world } from "./dunia";

const LINKS = [
  { href: "#coba", label: "Coba" },
  { href: "#makna", label: "Makna" },
  { href: "#model", label: "Model" },
  { href: "#sintaks", label: "Sintaks" },
  { href: "#contoh", label: "Contoh" },
  { href: "#perangkat", label: "Perangkat" },
  { href: "#cerita", label: "Cerita" },
  { href: "#kutip", label: "Kutip" },
];

export function Nav() {
  const [open, setOpen] = useState(false);
  const change = (next: boolean) => {
    setOpen(next);
    world.setLocked(next);
  };
  return (
    <header className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-3 text-ink sm:top-5">
      <nav aria-label="Navigasi utama" className="pil pointer-events-auto flex items-center gap-1 p-1 text-[0.95rem] font-medium">
        <a href="#pembuka" className="flex min-h-11 items-center gap-2 rounded-full px-3 font-bold">
          <PermataMark className="size-6" />
          Permata
        </a>
        <ul className="hidden items-center lg:flex">
          {LINKS.map((link) => (
            <li key={link.href}>
              <a href={link.href} className="flex min-h-11 items-center rounded-full px-3 transition-colors hover:bg-paper">
                {link.label}
              </a>
            </li>
          ))}
        </ul>
        <Dialog.Root open={open} onOpenChange={change}>
          <Dialog.Trigger className="min-h-11 rounded-full px-3 lg:hidden">Menu</Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="laci-latar" />
            <Dialog.Content
              aria-describedby={undefined}
              className="publik-malam fixed inset-x-3 top-3 z-[60] border border-line rounded-3xl bg-surface p-3 text-ink"
              onCloseAutoFocus={(event) => event.preventDefault()}
            >
              <div className="flex items-center justify-between pl-3">
                <Dialog.Title className="font-bold">Menu</Dialog.Title>
                <Dialog.Close className="min-h-11 rounded-full px-4 font-medium">Tutup</Dialog.Close>
              </div>
              <ul className="mt-1 grid grid-cols-2">
                {LINKS.map((link) => (
                  <li key={link.href}>
                    {/* Kunci gulir dilepas lebih dulu, lalu tautan bekerja seperti biasa. */}
                    <a href={link.href} onClick={() => change(false)} className="flex min-h-12 items-center rounded-xl px-3 text-lg font-semibold">
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <Link href="/masuk" className="flex min-h-11 items-center rounded-full bg-ink px-4 font-semibold text-surface transition-colors hover:bg-white">
          Masuk
        </Link>
      </nav>
    </header>
  );
}
