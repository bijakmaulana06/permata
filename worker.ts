import type { ExecutionContext, ScheduledController } from "@cloudflare/workers-types";
// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- berkas ini baru ada setelah build
// @ts-ignore
import handler from "./.open-next/worker.js";

interface WorkerEnv {
  APP_URL?: string;
  CRON_SECRET?: string;
}

/** Pintu masuk Cloudflare Workers: halaman web dan pekerjaan setiap menit. */
const worker = {
  fetch: handler.fetch,
  async scheduled(_event: ScheduledController, env: WorkerEnv, ctx: ExecutionContext) {
    // Database lebih dulu, agar pengingat dikirim dari database yang benar.
    for (const job of ["database", "reminders"]) {
      const url = new URL(`/api/cron/${job}`, env.APP_URL ?? "http://localhost:3000");
      const request = new Request(url, { method: "POST", headers: { authorization: `Bearer ${env.CRON_SECRET ?? ""}` } });
      const response: Response = await handler.fetch(request, env, ctx);
      const text = await response.text();
      if (!response.ok) console.error(`Jadwal ${job} gagal`, response.status, text.slice(0, 300));
    }
  },
};
export default worker;
