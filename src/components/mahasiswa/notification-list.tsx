"use client";

import Link from "next/link";
import { markReadAction } from "@/app/mahasiswa/actions";
import type { listNotifications } from "@/server/student/notifications";
import { shortWhen } from "./format";
import { ErrorText } from "./ui";
import { useAction } from "./use-action";

export function NotificationList({ items }: { items: Awaited<ReturnType<typeof listNotifications>> }) {
  const { run, isPending, error } = useAction();
  if (items.length === 0) {
    return (
      <p className="mt-4 max-w-[56ch] text-ink-soft">
        Belum ada notifikasi. Pengingat kelas dan pesan dosen akan muncul di sini. Waktu pengingat dapat diatur di{" "}
        <Link href="/mahasiswa#pengingat" className="font-semibold text-emerald underline underline-offset-4">
          Kelas saya
        </Link>
        .
      </p>
    );
  }
  return (
    <>
      {items.some((item) => !item.isRead) && (
        <button className="button-secondary mt-6" disabled={isPending} onClick={() => run(() => markReadAction())}>
          Tandai semua sudah dibaca
        </button>
      )}
      <ErrorText>{error}</ErrorText>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {items.map((item) => (
          <li key={item.id} className="py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className={item.isRead ? "font-medium" : "font-bold"}>{item.title}</h2>
              <time dateTime={item.createdAt.toISOString()} className="text-sm text-ink-soft">
                {shortWhen(item.createdAt)}
              </time>
            </div>
            <p className="mt-1 max-w-[68ch] whitespace-pre-line text-ink-soft">{item.body}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-6 text-sm font-semibold">
              {item.href && (
                <Link
                  href={item.href}
                  onClick={() => !item.isRead && run(() => markReadAction(item.id))}
                  className="flex min-h-11 items-center text-emerald underline underline-offset-4"
                >
                  Buka tugas
                </Link>
              )}
              {!item.isRead && (
                <button className="min-h-11 text-ink-soft hover:text-ink" disabled={isPending} onClick={() => run(() => markReadAction(item.id))}>
                  Tandai sudah dibaca
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
