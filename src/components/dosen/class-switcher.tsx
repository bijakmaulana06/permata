"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

/** Berpindah kelas tanpa meninggalkan bagian yang sedang dibuka. */
export function ClassSwitcher({ current, classes }: { current: string; classes: readonly { id: string; name: string }[] }) {
  const router = useRouter();
  const section = usePathname().split("/")[3] ?? "kesiapan";
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Pilih kelas"
      value={current}
      disabled={pending}
      onChange={(event) => {
        const { value } = event.target;
        start(() => router.push(value === "daftar" ? "/dosen/kelas" : `/dosen/${value}/${section}`));
      }}
      className="min-h-11 max-w-36 truncate rounded-lg border border-control bg-surface px-2 text-sm font-semibold sm:max-w-48"
    >
      {classes.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
      <option value="daftar">Semua kelas dan kelas baru</option>
    </select>
  );
}
