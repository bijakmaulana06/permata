"use client";

import { useState, useTransition } from "react";
import { changeRole } from "@/app/admin/pengguna/actions";
import { isRedirect } from "@/components/demo/is-redirect";
import { ConfirmDialog } from "./confirm-dialog";
import { ASSIGNABLE_ROLES, ROLE_EFFECT, ROLE_LABEL, type AssignableRole } from "./role-labels";

export function RoleSelect({
  userId,
  name,
  role,
  isSelf,
}: {
  userId: string;
  name: string;
  role: AssignableRole;
  isSelf: boolean;
}) {
  const [next, setNext] = useState<AssignableRole>();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [pending, startTransition] = useTransition();

  function save() {
    if (!next) return;
    setError(undefined);
    startTransition(async () => {
      try {
        const state = await changeRole({ userId, role: next });
        setError(state.error);
        setDone(state.success);
        if (!state.error) setNext(undefined);
      } catch (cause) {
        if (!isRedirect(cause)) setError("Koneksi terputus. Coba lagi saat jaringan kembali.");
      }
    });
  }

  return (
    <>
      <select
        aria-label={`Peran ${name}`}
        className="field sm:w-56"
        value={next ?? role}
        onChange={(event) => {
          setDone(undefined);
          setError(undefined);
          setNext(event.target.value as AssignableRole);
        }}
      >
        {ASSIGNABLE_ROLES.map((value) => (
          <option key={value} value={value}>
            {ROLE_LABEL[value]}
          </option>
        ))}
      </select>
      <p role="status" className="mt-1 text-sm font-medium text-emerald empty:hidden">
        {done}
      </p>
      <ConfirmDialog
        open={next !== undefined && next !== role}
        onOpenChange={(open) => !open && setNext(undefined)}
        title={`Ubah peran ${name}?`}
        description={
          next && (
            <>
              <p>
                Dari {ROLE_LABEL[role]} menjadi <strong className="text-ink">{ROLE_LABEL[next]}</strong>.{" "}
                {ROLE_EFFECT[next]}
              </p>
              {isSelf && <p className="font-medium text-amber">Ini akun Anda. Anda langsung keluar dari area ini.</p>}
            </>
          )
        }
        confirmLabel="Ubah peran"
        pendingLabel="Menyimpan…"
        pending={pending}
        error={error}
        onConfirm={save}
      />
    </>
  );
}
