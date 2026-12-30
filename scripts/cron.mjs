// Penjadwal kecil: memanggil endpoint pengingat setiap lima menit.
const url = `${process.env.CRON_TARGET ?? "http://app:3000"}/api/cron/reminders`;
const secret = process.env.CRON_SECRET;
const everyMs = 5 * 60_000;
if (!secret) throw new Error("CRON_SECRET belum diatur.");

async function tick() {
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(4 * 60_000),
    });
    console.log(new Date().toISOString(), response.status, await response.text());
  } catch (error) {
    console.error(new Date().toISOString(), "Pengingat gagal dijalankan:", error.message);
  }
}

for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(0));
for (;;) {
  await tick();
  await new Promise((resolve) => setTimeout(resolve, everyMs - (Date.now() % everyMs)));
}
