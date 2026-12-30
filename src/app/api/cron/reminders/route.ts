import { requireCron } from "@/server/cron-auth";
import { getDb } from "@/server/db";
import { getEnv } from "@/server/env";
import { respond } from "@/server/http";
import { markCronRun } from "@/server/developer/status";
import { getMailer } from "@/server/mail";
import { runReminders } from "@/server/reminder-runner";

export function POST(request: Request) {
  return respond(async () => {
    requireCron(request);
    markCronRun();
    return runReminders(getDb(), { now: new Date(), appUrl: getEnv().APP_URL, sendMail: await getMailer() });
  });
}
