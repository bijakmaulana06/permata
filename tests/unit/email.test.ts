import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mailHtml } from "@/lib/mail-html";
import { getService } from "@/lib/service-settings";
import { explainResend } from "@/server/developer/checks";
import { emailChannel, type Env } from "@/server/env";
import { createResendMailer, MailError, quotaReset } from "@/server/mail";
import { open, seal } from "@/server/secret-box";

interface Reply {
  status: number;
  body: unknown;
  headers?: Record<string, string>;
}
let server: Server;
let baseUrl: string;
let replies: Reply[];
let seen: { headers: IncomingHttpHeaders; body: Record<string, unknown> }[];
const waits: number[] = [];

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  seen = [];
  waits.length = 0;
  server = createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    seen.push({ headers: request.headers, body: JSON.parse(raw) });
    const reply = replies.shift()!;
    response.writeHead(reply.status, { "content-type": "application/json", ...reply.headers });
    response.end(JSON.stringify(reply.body));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => new Promise((resolve) => server.close(resolve)));

const mailer = () =>
  createResendMailer(
    { apiKey: "re_uji", from: "Permata <halo@mail.test>" },
    { baseUrl, wait: async (ms) => void waits.push(ms) },
  );
const mail = { to: "rani@kampus.test", subject: "Halo", text: "Isi", idempotencyKey: "pengingat/1" };
const failure = (status: number, name: string, message = "pesan") => ({ status, body: { statusCode: status, name, message } });

it("mengulang batas laju dan gangguan server dengan kunci yang sama", async () => {
  replies = [
    { ...failure(429, "rate_limit_exceeded"), headers: { "retry-after": "2" } },
    failure(500, "internal_server_error"),
    { status: 200, body: { id: "e1" } },
  ];
  await mailer()(mail);
  expect(seen.map((row) => row.headers["idempotency-key"])).toEqual(["pengingat/1", "pengingat/1", "pengingat/1"]);
  expect(waits).toEqual([2000, 1000]);
  expect(seen[0].body).toMatchObject({ from: "Permata <halo@mail.test>", to: "rani@kampus.test", text: "Isi" });
  expect(seen[0].body).not.toHaveProperty("idempotencyKey");
});

it("tidak mengulang permintaan yang ditolak, dan berhenti setelah tiga gangguan", async () => {
  replies = [failure(403, "validation_error", "The mail.test domain is not verified.")];
  const error = await mailer()(mail).catch((cause) => cause);
  expect(error).toBeInstanceOf(MailError);
  expect(explainResend(error)).toContain("belum diverifikasi");
  expect(seen).toHaveLength(1);

  replies = [500, 500, 500].map((status) => failure(status, "internal_server_error"));
  await expect(mailer()(mail)).rejects.toBeInstanceOf(MailError);
  expect(seen).toHaveLength(4);
});

it("menunda sampai kuota harian terbuka lagi", async () => {
  replies = [failure(429, "daily_quota_exceeded")];
  const error = await mailer()(mail).catch((cause) => cause);
  expect(seen).toHaveLength(1);
  expect(error.retryAt.getTime()).toBeGreaterThan(Date.now());
  expect(quotaReset(new Date("2026-12-31T20:00:00Z")).toISOString()).toBe("2027-01-01T00:05:00.000Z");
});

it("mengulang saat jaringan terputus", async () => {
  const offline = createResendMailer(
    { apiKey: "re_uji", from: "a@mail.test" },
    { baseUrl: "http://127.0.0.1:1", wait: async (ms) => void waits.push(ms) },
  );
  await expect(offline(mail)).rejects.toBeInstanceOf(MailError);
  expect(waits).toHaveLength(2);
});

it("mendahulukan Resend dan memerlukan pengirim", () => {
  const env = { EMAIL_FROM: "a@b.test", RESEND_API_KEY: "re_x", SMTP_HOST: "smtp.b.test" } as Env;
  expect(emailChannel(env)).toBe("RESEND");
  expect(emailChannel({ ...env, RESEND_API_KEY: undefined })).toBe("SMTP");
  expect(emailChannel({ ...env, EMAIL_FROM: undefined })).toBeNull();
});

it("meng-escape isi surat dan membuat tombol dari alamat", () => {
  const html = mailHtml({ subject: "<b>", text: 'Halo <img src=x>\n\nhttps://a.test/?x=1&y="2' });
  expect(html).not.toContain("<img");
  expect(html).not.toContain("<b>");
  expect(html).toContain('href="https://a.test/?x=1&amp;y=&quot;2"');
});

it("hanya membuka nilai dengan rahasia dan nama yang benar", () => {
  const sealed = seal("rahasia", "RESEND_API_KEY", "re_123");
  expect(sealed).not.toContain("re_123");
  expect(seal("rahasia", "RESEND_API_KEY", "re_123")).not.toBe(sealed);
  expect(open("rahasia", "RESEND_API_KEY", sealed)).toBe("re_123");
  expect(open("lain", "RESEND_API_KEY", sealed)).toBeNull();
  expect(open("rahasia", "SMTP_PASSWORD", sealed)).toBeNull();
  expect(open("rahasia", "RESEND_API_KEY", sealed.slice(0, 20))).toBeNull();
});

it("memeriksa bentuk isian", () => {
  const check = (key: string) => getService("resend").fields.find((field) => field.key === key)!.check;
  for (const good of ["a@mail.test.id", "Permata <a@mail.test.id>"]) expect(check("EMAIL_FROM").safeParse(good).success).toBe(true);
  for (const bad of ["Permata", "Permata <a>", "A <a@b.id>\nBcc: x@y.id"]) expect(check("EMAIL_FROM").safeParse(bad).success).toBe(false);
  expect(check("RESEND_API_KEY").safeParse("re_abc").success).toBe(true);
  for (const bad of ["abc", "re_a b"]) expect(check("RESEND_API_KEY").safeParse(bad).success).toBe(false);
});
