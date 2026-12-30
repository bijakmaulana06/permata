import { ServiceForm } from "@/components/developer/service-form";
import { SERVICES, type ServiceId, type SettingKey } from "@/lib/service-settings";
import { formatWib } from "@/lib/reminders";
import { getDb } from "@/server/db";
import { listChanges, listSettings } from "@/server/developer/services";
import { getReminderStatus } from "@/server/developer/status";
import { emailChannel, getEnv, isGoogleEnabled } from "@/server/env";
import { isStorageEnabled } from "@/server/publik/story-form";
import { loadSettings } from "@/server/settings";
import { getPlatform } from "@/server/edge/platform";
import { requireDeveloperPage } from "./guard";

const LABELS = Object.fromEntries(
  SERVICES.flatMap((service) => service.fields.map((field) => [field.key, `${service.title}: ${field.label}`])),
) as Record<SettingKey, string>;

export default async function DeveloperPage() {
  const user = await requireDeveloperPage();
  const db = getDb();
  const [views, settings, changes, reminders] = await Promise.all([
    listSettings(db, user),
    loadSettings(db),
    listChanges(db, user),
    getReminderStatus(db),
  ]);
  const env = getEnv();
  const origin = new URL(env.APP_URL).origin;
  const channel = emailChannel(settings);

  const state: Record<ServiceId, { on: boolean; text: string }> = {
    resend: {
      on: channel === "RESEND",
      text: channel === "RESEND" ? "Aktif, dipakai untuk semua email" : "Belum aktif",
    },
    smtp: {
      on: channel === "SMTP",
      text:
        channel === "SMTP"
          ? "Aktif, dipakai untuk semua email"
          : channel === "RESEND"
            ? "Tidak dipakai, email lewat Resend"
            : "Belum aktif",
    },
    google: isGoogleEnabled(settings) ? { on: true, text: "Aktif" } : { on: false, text: "Belum aktif" },
    r2: isStorageEnabled(settings) ? { on: true, text: "Aktif" } : { on: false, text: "Belum aktif" },
    turnstile:
      settings.TURNSTILE_SECRET_KEY && settings.NEXT_PUBLIC_TURNSTILE_SITE_KEY
        ? { on: true, text: "Aktif" }
        : { on: false, text: "Belum aktif" },
  };

  const notes: Partial<Record<ServiceId, { label: string; value: string }>> = {
    google: { label: "Isi Authorized redirect URI di Google dengan", value: `${origin}/api/auth/callback/google` },
    r2: {
      label: "Pasang CORS ini di bucket",
      value: JSON.stringify([
        { AllowedOrigins: [origin], AllowedMethods: ["PUT"], AllowedHeaders: ["*"], MaxAgeSeconds: 3600 },
      ]),
    },
  };

  const files = [
    { name: "APP_URL", purpose: "Alamat situs di dalam email dan tautan", value: env.APP_URL },
    ...(getPlatform() ? [] : [{ name: "DATABASE_URL", purpose: "Sambungan database", value: "Terisi" }]),
    { name: "AUTH_SECRET", purpose: "Mengunci sesi masuk dan isian di halaman ini", value: "Terisi" },
    { name: "CRON_SECRET", purpose: "Mengizinkan pengingat terjadwal", value: env.CRON_SECRET ? "Terisi" : "Belum diisi" },
  ];

  const facts = [
    {
      label: "Pemeriksaan jadwal terakhir",
      value: reminders.cronAt ? `${formatWib(reminders.cronAt)}` : "Belum ada sejak server dinyalakan",
    },
    { label: "Pengingat terkirim terakhir", value: reminders.lastSentAt ? formatWib(reminders.lastSentAt) : "Belum ada" },
    { label: "Menunggu dikirim", value: String(reminders.pending) },
    { label: "Gagal dikirim", value: String(reminders.failed) },
  ];

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Pengaturan layanan</h1>
      <p className="mt-2 max-w-[62ch] text-ink-soft">
        Perubahan langsung berlaku tanpa menyalakan ulang server. Kunci rahasia disimpan terenkripsi dan tidak pernah
        ditampilkan lagi.
      </p>

      <nav aria-label="Layanan" className="mt-8">
        <ul className="grid gap-x-10 border-y border-line py-2 sm:grid-cols-2">
          {SERVICES.map(({ id, title }) => (
            <li key={id}>
              <a href={`#${id}`} className="flex min-h-11 items-center justify-between gap-4 hover:underline">
                <span className="font-semibold">{title}</span>
                <span className={`text-right text-sm ${state[id].on ? "font-medium text-emerald" : "text-ink-soft"}`}>
                  {state[id].text}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {SERVICES.map((service) => (
        <section
          key={service.id}
          id={service.id}
          aria-labelledby={`judul-${service.id}`}
          className="grid scroll-mt-20 gap-x-16 gap-y-6 border-b border-line py-10 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]"
        >
          <div>
            <h2 id={`judul-${service.id}`} className="text-xl font-bold">
              {service.title}
            </h2>
            <p className="mt-2 text-ink-soft">{service.purpose}</p>
            {service.link && (
              <a
                href={service.link.href}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
              >
                {service.link.label}
              </a>
            )}
            {notes[service.id] && (
              <div className="mt-3 text-sm">
                <p className="text-ink-soft">{notes[service.id]!.label}</p>
                <code className="mt-1 block rounded-lg border border-line bg-surface p-3 wrap-anywhere select-all">
                  {notes[service.id]!.value}
                </code>
              </div>
            )}
          </div>
          <ServiceForm
            id={service.id}
            account={user.email}
            testLabel={service.testLabel}
            fields={service.fields.map(({ key, label, hint, placeholder, secret }) => ({
              label,
              hint,
              placeholder,
              secret: secret === true,
              ...views[key],
            }))}
          />
        </section>
      ))}

      <section aria-labelledby="judul-pengingat" className="border-b border-line py-10">
        <h2 id="judul-pengingat" className="text-xl font-bold">
          Pengingat belajar
        </h2>
        <dl className="mt-4 grid gap-x-10 gap-y-4 sm:grid-cols-2">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-sm text-ink-soft">{fact.label}</dt>
              <dd className="font-semibold tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section aria-labelledby="judul-berkas" className="border-b border-line py-10">
        <h2 id="judul-berkas" className="text-xl font-bold">
          {getPlatform() ? "Hanya lewat Environment Variables di Vercel" : "Hanya lewat berkas .env"}
        </h2>
        <p className="mt-2 max-w-[62ch] text-ink-soft">
          Server memerlukan isian ini sebelum halaman mana pun dapat dibuka. Bila AUTH_SECRET diganti, semua kunci di
          halaman ini harus diisi ulang.
        </p>
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {files.map((file) => (
            <li key={file.name} className="grid gap-x-6 py-3 sm:grid-cols-[12rem_1fr_auto]">
              <code className="font-semibold">{file.name}</code>
              <span className="text-ink-soft">{file.purpose}</span>
              <span className="wrap-anywhere">{file.value}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="judul-riwayat" className="py-10">
        <h2 id="judul-riwayat" className="text-xl font-bold">
          Riwayat perubahan
        </h2>
        {changes.length === 0 ? (
          <p className="mt-2 text-ink-soft">Belum ada perubahan dari halaman ini.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-t border-line">
            {changes.map((change) => (
              <li key={change.id} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_auto]">
                <span>
                  <strong className="font-semibold">{change.action}</strong>{" "}
                  {change.keys.map((key) => LABELS[key as SettingKey] ?? key).join(", ")}
                </span>
                <span className="text-sm text-ink-soft">
                  {change.actor}, {formatWib(change.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
