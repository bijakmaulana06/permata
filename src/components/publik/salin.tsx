"use client";

import { useEffect, useRef, useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("failed");
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 4000);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3">
      <button type="button" onClick={copy} className="min-h-11 font-semibold underline underline-offset-4">
        {label}
      </button>
      <span role="status" className={state === "failed" ? "text-amber" : "text-emerald"}>
        {state === "copied" && "Tersalin"}
        {state === "failed" && "Browser menolak. Pilih teksnya, lalu salin sendiri."}
      </span>
    </span>
  );
}
