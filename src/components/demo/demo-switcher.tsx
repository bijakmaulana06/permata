"use client";

import Link from "next/link";
import { Popover } from "radix-ui";
import { useState, useTransition } from "react";
import { enterDemo } from "@/app/demo/actions";
import type { DemoRole } from "@/server/demo/persona";
import { isRedirect } from "./is-redirect";
import { ResetButton } from "./reset-button";
import { DEMO_ROLES } from "./roles";

const item = "flex min-h-11 items-center rounded-lg px-3 text-left font-semibold";

function RoleList({ current, teacherHref, className }: { current: DemoRole | null; teacherHref: string; className: string }) {
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState<DemoRole>();
  const [error, setError] = useState<string>();

  function enter(role: Exclude<DemoRole, "teacher">) {
    setTarget(role);
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await enterDemo(role);
        setError(state.error);
      } catch (cause) {
        if (!isRedirect(cause)) setError("Koneksi terputus. Coba lagi.");
      }
    });
  }

  return (
    <>
      <ul className={className}>
        {DEMO_ROLES.map(({ role, label }) => (
          <li key={role}>
            {role === current ? (
              <span aria-current="true" className={`${item} bg-paper text-ink`}>
                {label}
              </span>
            ) : role === "teacher" ? (
              <Link href={teacherHref} className={`${item} hover:bg-paper/15`}>
                {label}
              </Link>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() => enter(role)}
                className={`${item} w-full hover:bg-paper/15 disabled:opacity-70`}
              >
                {pending && target === role ? "Membuka…" : label}
              </button>
            )}
          </li>
        ))}
      </ul>
      <p role="alert" className="px-3 text-sm font-medium empty:hidden">
        {error}
      </p>
    </>
  );
}

/** Satu baris di layar lebar, satu tombol yang membuka daftar di ponsel. */
export function DemoSwitcher({ current, teacherHref }: { current: DemoRole | null; teacherHref: string }) {
  const label = DEMO_ROLES.find(({ role }) => role === current)?.label;
  const reset = (
    <ResetButton
      fromTeacher={current === "teacher"}
      className={`${item} w-full underline decoration-paper/50 underline-offset-4 hover:bg-paper/15 lg:w-auto`}
    />
  );
  return (
    <>
      <div className="hidden w-full items-center gap-4 lg:flex">
        <p className="shrink-0">Mode Demo, lihat sebagai</p>
        <RoleList current={current} teacherHref={teacherHref} className="flex gap-1" />
        <div className="ml-auto">{reset}</div>
      </div>
      <div className="flex w-full items-center justify-between gap-3 lg:hidden">
        <p className="min-w-0 truncate">
          Demo{label && <>: <strong>{label}</strong></>}
        </p>
        <Popover.Root>
          <Popover.Trigger className={`${item} shrink-0 border border-paper/60`}>Ganti peran</Popover.Trigger>
          <Popover.Portal>
            <Popover.Content
              side="top"
              align="end"
              sideOffset={12}
              collisionPadding={16}
              aria-label="Pilihan Mode Demo"
              className="z-40 grid w-64 gap-2 rounded-xl bg-ink p-2 text-paper shadow-xl"
            >
              <RoleList current={current} teacherHref={teacherHref} className="grid gap-1" />
              <div className="border-t border-paper/25 pt-2">{reset}</div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </>
  );
}
