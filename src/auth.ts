import { createHash } from "node:crypto";
import { PrismaAdapter } from "@auth/prisma-adapter";
import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import Nodemailer from "next-auth/providers/nodemailer";
import { z } from "zod";
import { getDb } from "@/server/db";
import { isDemoEnabled, isEmailEnabled, isGoogleEnabled, type Env } from "@/server/env";
import { createMailer } from "@/server/mail";
import { verifyPassword } from "@/server/password";
import { createRateLimiter } from "@/server/rate-limit";
import { DEMO_EMAILS } from "@/server/seed/demo";
import { getSettings } from "@/server/settings";
import { clientIp } from "@/server/validation/client-ip";

const FIFTEEN_MINUTES = 15 * 60_000;
const allowPassword = createRateLimiter("sandi", 8, FIFTEEN_MINUTES);
const allowMagicLink = createRateLimiter("tautan-email", 4, FIFTEEN_MINUTES);

const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

const demoSchema = z.object({ persona: z.enum(["student", "lecturer", "coordinator"]) });

function providers(env: Env): NextAuthConfig["providers"] {
  const list: NextAuthConfig["providers"] = [
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(raw, request) {
        const parsed = credentialsSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { email, password } = parsed.data;
        // Kunci memuat alamat IP agar orang lain tidak dapat mengunci akun korban.
        const ip = clientIp(request.headers);
        if (!(await allowPassword(`${email}|${ip}`))) return null;

        const user = await getDb().user.findUnique({ where: { email } });
        const isValid = await verifyPassword(password, user?.passwordHash);
        if (!user || !isValid || user.isDemoSandbox) return null;
        return { id: user.id, name: user.name, email: user.email };
      },
    }),
    // Mode Demo: hanya tiga akun simulasi, hanya data sandbox, tanpa kata sandi.
    Credentials({
      id: "demo",
      credentials: { persona: {} },
      async authorize(raw) {
        const parsed = demoSchema.safeParse(raw);
        if (!parsed.success || !isDemoEnabled()) return null;
        const user = await getDb().user.findUnique({ where: { email: DEMO_EMAILS[parsed.data.persona] } });
        if (!user?.isDemoSandbox) return null;
        return { id: user.id, name: user.name, email: user.email };
      },
    }),
  ];
  if (isGoogleEnabled(env)) {
    list.push(Google({ clientId: env.AUTH_GOOGLE_ID, clientSecret: env.AUTH_GOOGLE_SECRET }));
  }
  if (isEmailEnabled(env)) {
    list.push(
      Nodemailer({
        // Hanya syarat Auth.js. Surat dikirim `createMailer`, lewat Resend atau SMTP.
        server: "smtp://localhost",
        from: env.EMAIL_FROM,
        maxAge: 15 * 60,
        async sendVerificationRequest({ identifier, url }) {
          const send = createMailer(env);
          if (!send) throw new Error("Email belum diatur.");
          await send({
            to: identifier,
            idempotencyKey: `tautan-masuk/${createHash("sha256").update(url).digest("hex")}`,
            subject: "Tautan masuk ruang belajar Permata",
            text: `Buka tautan berikut untuk masuk ke ruang belajar Permata:\n\n${url}\n\nTautan berlaku 15 menit dan hanya dapat dipakai sekali. Abaikan pesan ini bila Anda tidak memintanya.`,
          });
        },
      }),
    );
  }
  return list;
}

// Bentuk fungsi membuat konfigurasi dibaca per permintaan, bukan saat build.
export const { handlers, auth, signIn, signOut } = NextAuth(async () => ({
  adapter: PrismaAdapter(getDb()),
  // Masuk dengan kata sandi memerlukan sesi JWT. Peran tidak disimpan di token:
  // `requireUser` selalu membacanya dari database.
  session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
  pages: { signIn: "/masuk", verifyRequest: "/masuk", error: "/masuk" },
  providers: providers(await getSettings()),
  callbacks: {
    async signIn({ user, account, profile, email }) {
      if (account?.provider === "google" && profile?.email_verified !== true) return false;
      if (email?.verificationRequest && !(await allowMagicLink(user.email ?? ""))) return false;
      if (user.email && account?.provider !== "demo") {
        const existing = await getDb().user.findUnique({ where: { email: user.email } });
        // Akun simulasi hanya dapat dibuka lewat Mode Demo.
        if (existing?.isDemoSandbox) return false;
        // Developer memegang kunci email dan Google, jadi hanya kata sandi yang berlaku.
        if (existing?.role === "DEVELOPER" && account?.provider !== "credentials") return false;
      }
      return true;
    },
    jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
}));
