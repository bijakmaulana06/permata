import type { Metadata } from "next";
import { ROLE_LABEL } from "@/components/admin/role-labels";
import { StaffForm } from "@/components/developer/staff-form";
import { getDb } from "@/server/db";
import { listStaff } from "@/server/developer/accounts";
import { getEnv } from "@/server/env";
import { requireDeveloperPage } from "../guard";

export const metadata: Metadata = { title: "Akun dosen" };

export default async function StaffPage() {
  const user = await requireDeveloperPage();
  const staff = await listStaff(getDb(), user);
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Akun dosen</h1>
      <p className="mt-2 max-w-[62ch] text-ink-soft">
        Buat akun Dosen Koordinator dan Dosen. Setelah koordinator pertama masuk, ia juga dapat mengatur peran pengguna
        lain dari menu Pengguna.
      </p>
      <StaffForm
        account={user.email}
        loginUrl={new URL("/masuk", getEnv().APP_URL).toString()}
        staff={staff.map(({ id, name, email, role }) => ({ id, name: name ?? email, email, role: ROLE_LABEL[role] }))}
      />
    </>
  );
}
