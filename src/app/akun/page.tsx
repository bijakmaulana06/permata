import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ROLE_LABEL } from "@/components/admin/role-labels";
import { getCurrentUser } from "@/server/session";
import { getDb } from "@/server/db";
import { MIN_PASSWORD_LENGTH } from "@/server/password";
import { logout } from "./actions";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Akun" };

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  const { passwordHash } = await getDb().user.findUniqueOrThrow({
    where: { id: user.id },
    select: { passwordHash: true },
  });

  return (
    <main className="mx-auto min-h-dvh max-w-3xl px-5 py-12 sm:py-20">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{user.name ?? user.email}</h1>
          <p className="mt-2 text-ink-soft">
            {ROLE_LABEL[user.role]}, {user.email}
          </p>
        </div>
        <form action={logout}>
          <button className="button-secondary">Keluar</button>
        </form>
      </div>
      <section className="mt-12 border-t border-line pt-8">
        <h2 className="mb-6 text-xl font-bold">{passwordHash ? "Ganti kata sandi" : "Buat kata sandi"}</h2>
        <PasswordForm hasPassword={passwordHash !== null} minLength={MIN_PASSWORD_LENGTH} />
      </section>
    </main>
  );
}
