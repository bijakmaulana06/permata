import type { ActionState } from "@/server/action";

/** Hasil Server Action di bawah formulir, dibacakan pembaca layar. */
export function FormNote({ state }: { state: ActionState }) {
  return (
    <p
      role={state.error ? "alert" : "status"}
      className={`text-sm font-medium empty:hidden ${state.error ? "text-amber" : "text-emerald"}`}
    >
      {state.error ?? state.success}
    </p>
  );
}
