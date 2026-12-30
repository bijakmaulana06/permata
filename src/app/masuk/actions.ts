"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export interface LoginState {
  error?: string;
}

/** Mengarahkan setiap peran ke ruang kerjanya. */
const AFTER_LOGIN = "/masuk";

export async function loginWithPassword(_state: LoginState, form: FormData): Promise<LoginState> {
  try {
    await signIn("credentials", {
      email: form.get("email"),
      password: form.get("password"),
      redirectTo: AFTER_LOGIN,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Email atau kata sandi tidak cocok. Setelah beberapa kali gagal, tunggu 15 menit." };
    }
    throw error;
  }
  return {};
}

export async function loginWithLink(_state: LoginState, form: FormData): Promise<LoginState> {
  try {
    await signIn("nodemailer", { email: form.get("email"), redirectTo: AFTER_LOGIN });
  } catch (error) {
    if (error instanceof AuthError) {
      return { error: "Tautan belum dapat dikirim. Periksa alamat email, lalu coba lagi beberapa menit lagi." };
    }
    throw error;
  }
  return {};
}

export async function loginWithGoogle() {
  await signIn("google", { redirectTo: AFTER_LOGIN });
}
