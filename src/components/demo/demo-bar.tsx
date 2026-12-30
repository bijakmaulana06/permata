import { DEMO_HOME, demoAccountOf } from "@/server/demo/persona";
import { getCurrentUser } from "@/server/session";
import { DemoSwitcher } from "./demo-switcher";

/**
 * Bar pengalih Mode Demo. Tidak tampil untuk pengguna nyata.
 *
 * Bar menempel di tepi bawah dan memesan ruangnya sendiri lewat `--demo-bar`:
 * isi halaman tidak tertutup, dan elemen lain yang menempel di bawah cukup
 * memakai `bottom: var(--demo-bar, 0px)`.
 *
 * `current="teacher"` dipakai halaman validasi demo, yang juga dibuka tanpa akun.
 */
export async function DemoBar({ current }: { current?: "teacher" }) {
  const user = await getCurrentUser();
  if (user ? !user.isDemoSandbox : current !== "teacher") return null;

  return (
    <>
      <style>{`:root{--demo-bar:calc(3.5rem + env(safe-area-inset-bottom));scroll-padding-bottom:var(--demo-bar)}body{padding-bottom:var(--demo-bar)}`}</style>
      <aside
        aria-label="Mode Demo"
        className="fixed inset-x-0 bottom-0 z-40 flex h-(--demo-bar) items-center bg-ink px-4 pb-[env(safe-area-inset-bottom)] text-sm text-paper sm:px-6 print:hidden"
      >
        <DemoSwitcher current={current ?? demoAccountOf(user)} teacherHref={DEMO_HOME.teacher} />
      </aside>
    </>
  );
}
