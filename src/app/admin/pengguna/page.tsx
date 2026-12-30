import type { Metadata } from "next";
import Form from "next/form";
import { Pager, readPage } from "@/components/admin/pager";
import { ASSIGNABLE_ROLES, ROLE_LABEL, type AssignableRole } from "@/components/admin/role-labels";
import { RoleSelect } from "@/components/admin/role-select";
import { listUsers, USERS_PER_PAGE } from "@/server/admin/users";
import { getDb } from "@/server/db";
import { requireCoordinatorPage } from "../guard";

export const metadata: Metadata = { title: "Pengguna" };

export default async function UsersPage({
  searchParams,
}: {
  searchParams: Promise<{ cari?: string | string[]; peran?: string; hal?: string }>;
}) {
  const user = await requireCoordinatorPage();
  const params = await searchParams;
  const query = typeof params.cari === "string" ? params.cari : "";
  const role = ASSIGNABLE_ROLES.find((value) => value === params.peran);
  const page = readPage(params.hal);
  const { total, users } = await listUsers(getDb(), user, { query, role, page });
  const isFiltered = query !== "" || role !== undefined;

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Pengguna</h1>
      <p className="mt-2 max-w-[60ch] text-ink-soft">
        {user.isDemoSandbox
          ? "Daftar akun simulasi. Peran hanya dapat diubah oleh Dosen Koordinator di luar Mode Demo."
          : "Akun baru masuk sebagai Mahasiswa. Tetapkan Dosen dan Koordinator dari sini."}
      </p>
      <Form action="/admin/pengguna" className="mt-6 grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
        <div className="grid gap-2">
          <label htmlFor="cari" className="font-semibold">
            Nama atau email
          </label>
          <input id="cari" name="cari" type="search" defaultValue={query} maxLength={100} className="field" />
        </div>
        <div className="grid gap-2">
          <label htmlFor="peran" className="font-semibold">
            Peran
          </label>
          <select id="peran" name="peran" defaultValue={role ?? ""} className="field">
            <option value="">Semua peran</option>
            {ASSIGNABLE_ROLES.map((value) => (
              <option key={value} value={value}>
                {ROLE_LABEL[value]}
              </option>
            ))}
          </select>
        </div>
        <button className="button-primary">Cari pengguna</button>
      </Form>

      <p role="status" className="mt-8 text-ink-soft tabular-nums">
        {total === 0
          ? isFiltered
            ? "Tidak ada pengguna yang cocok. Periksa ejaan atau pilih semua peran."
            : "Belum ada pengguna."
          : `${total} pengguna`}
      </p>
      {users.length > 0 && (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {users.map((row) => {
            const name = row.name ?? row.email;
            const facts = [
              row._count.teaching > 0 && `mengampu ${row._count.teaching} kelas`,
              row._count.enrollments > 0 && `mengikuti ${row._count.enrollments} kelas`,
            ].filter(Boolean);
            return (
              <li key={row.id} className="grid gap-x-6 gap-y-3 py-3 sm:grid-cols-[1fr_12rem_14rem] sm:items-center">
                <div className="min-w-0 wrap-anywhere">
                  <p className="font-semibold">
                    {name}
                    {row.id === user.id && <span className="font-normal text-ink-soft"> (Anda)</span>}
                  </p>
                  {row.name && <p className="text-sm text-ink-soft">{row.email}</p>}
                </div>
                <p className="text-sm text-ink-soft first-letter:uppercase">{facts.join(", ") || "Belum ada kelas"}</p>
                {user.isDemoSandbox ? (
                  <p>{ROLE_LABEL[row.role]}</p>
                ) : (
                  <div>
                    <RoleSelect userId={row.id} name={name} role={row.role as AssignableRole} isSelf={row.id === user.id} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pager
        page={page}
        total={total}
        perPage={USERS_PER_PAGE}
        hrefFor={(next) =>
          `/admin/pengguna?${new URLSearchParams({ cari: query, peran: role ?? "", hal: String(next) })}`
        }
      />
    </>
  );
}
