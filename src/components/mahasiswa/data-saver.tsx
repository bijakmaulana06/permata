"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { DATA_SAVER_COOKIE } from "./cookies";

const DataSaver = createContext<{ isOn: boolean; set: (isOn: boolean) => void }>({ isOn: false, set: () => {} });
export const useDataSaver = () => useContext(DataSaver);

/** Nilai awal dibaca server dari cookie, jadi berkas 3D tidak sempat diminta. */
export function DataSaverProvider({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [isOn, setIsOn] = useState(initial);
  function set(next: boolean) {
    document.cookie = `${DATA_SAVER_COOKIE}=${next ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`;
    setIsOn(next);
  }
  return <DataSaver value={{ isOn, set }}>{children}</DataSaver>;
}

export function DataSaverToggle() {
  const { isOn, set } = useDataSaver();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isOn}
      aria-label="Mode Hemat Kuota"
      onClick={() => set(!isOn)}
      className="flex min-h-11 items-center gap-2 text-sm font-medium"
    >
      <span>
        Hemat<span className="hidden lg:inline"> kuota</span>
      </span>
      <span
        aria-hidden="true"
        className={`flex h-6 w-10 items-center rounded-full border px-0.5 transition-colors duration-200 ${
          isOn ? "border-emerald bg-emerald" : "border-control bg-surface"
        }`}
      >
        <span className={`size-4.5 rounded-full transition-transform duration-200 ${isOn ? "translate-x-4 bg-white" : "bg-control"}`} />
      </span>
    </button>
  );
}
