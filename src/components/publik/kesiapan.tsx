"use client";

import { useEffect, useSyncExternalStore } from "react";
import { world } from "./dunia";
import { READINESS_ITEMS } from "./perangkat";

const KEY = "permata:kesiapan-kelas";
const EVENT = "permata:kesiapan";

/** Bila penyimpanan browser diblokir, centang tetap bekerja selama halaman terbuka. */
let memory = "[]";
function read(): string {
  try {
    return localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
}
function write(ids: string[]) {
  memory = JSON.stringify(ids);
  try {
    localStorage.setItem(KEY, memory);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}
function parse(value: string): string[] {
  try {
    const ids: unknown = JSON.parse(value);
    return Array.isArray(ids) ? READINESS_ITEMS.map((item) => item.id).filter((id) => ids.includes(id)) : [];
  } catch {
    return [];
  }
}
function subscribe(listener: () => void) {
  window.addEventListener(EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

export function ReadinessChecklist() {
  const checked = parse(useSyncExternalStore(subscribe, read, () => "[]"));
  const count = checked.length;
  const total = READINESS_ITEMS.length;

  useEffect(() => {
    world.readiness = count / total;
    world.redraw();
  }, [count, total]);

  return (
    <div>
      <p role="status" className="text-xl font-semibold">
        <span className="tabular-nums">
          {count} dari {total}
        </span>{" "}
        {count === total ? "tersedia. Kelas Anda siap dimulai." : "tersedia"}
      </p>
      <ul className="mt-4">
        {READINESS_ITEMS.map((item) => (
          <li key={item.id}>
            <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2.5 leading-snug">
              <input
                type="checkbox"
                checked={checked.includes(item.id)}
                onChange={(event) => write(event.target.checked ? [...checked, item.id] : checked.filter((id) => id !== item.id))}
                className="mt-0.5 size-5 shrink-0 accent-[#e59a3c]"
              />
              {item.label}
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-x-5">
        <p className="redup">Centang tersimpan di perangkat ini saja.</p>
        {count > 0 && (
          <button type="button" onClick={() => write([])} className="min-h-11 font-medium underline underline-offset-4">
            Kosongkan
          </button>
        )}
      </div>
    </div>
  );
}
