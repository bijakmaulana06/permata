import { headers } from "next/headers";
import Link from "next/link";
import { DemoBar } from "@/components/demo/demo-bar";
import { PermataMark } from "@/components/permata/permata-mark";
import { formatWib } from "@/components/validasi/format";
import { ProductPanel } from "@/components/validasi/product-panel";
import { ValidationForm } from "@/components/validasi/validation-form";
import { ClosedLink, ValidationMessage } from "@/components/validasi/validation-message";
import { ValidationReceipt } from "@/components/validasi/validation-receipt";
import { getDb } from "@/server/db";
import { clientIp } from "@/server/validation/client-ip";
import { allowTokenLookup, TOO_MANY_LOOKUPS } from "@/server/validation/lookup-limit";
import { getValidationSheet } from "@/server/validation/sheet";

export default async function ValidationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await allowTokenLookup(clientIp(await headers())))) {
    return (
      <ValidationMessage title="Tunggu sebentar">
        <p className="text-lg text-ink-soft">{TOO_MANY_LOOKUPS}</p>
      </ValidationMessage>
    );
  }
  const sheet = await getValidationSheet(getDb(), token);
  if (!sheet) return <ClosedLink />;

  return (
    <div className={sheet.receipt ? undefined : "lg:flex lg:h-[calc(100dvh-var(--demo-bar,0px))] lg:flex-col"}>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 border-b border-line px-4 py-2 sm:px-6">
        <p className="flex items-center gap-2 font-bold">
          <PermataMark /> Lembar validasi produk
        </p>
        <p className="text-sm text-ink-soft">
          {sheet.isDemo ? (
            <>
              Data contoh.{" "}
              <Link href="/demo" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
                Tentang Mode Demo
              </Link>
            </>
          ) : (
            `Tautan berlaku sampai ${formatWib(sheet.expiresAt)}`
          )}
        </p>
      </header>
      {sheet.receipt ? (
        <main>
          <ValidationReceipt sheet={sheet} receipt={sheet.receipt} />
        </main>
      ) : (
        <main className="lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,38rem)]">
          <section aria-label="Produk yang dinilai" tabIndex={0} className="relative -outline-offset-4 lg:overflow-y-auto">
            <ProductPanel sheet={sheet} token={token} />
          </section>
          <section
            id="penilaian"
            aria-label="Lembar penilaian"
            className="relative border-t border-line bg-surface lg:scroll-pb-40 lg:overflow-y-auto lg:border-t-0 lg:border-l"
          >
            <ValidationForm token={token} inviteId={sheet.inviteId} aspects={sheet.aspects} />
          </section>
        </main>
      )}
      {sheet.isDemo && <DemoBar current="teacher" />}
    </div>
  );
}
