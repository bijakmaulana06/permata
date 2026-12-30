import { ZodError } from "zod";
import { AccessError } from "./access";

/** Bentuk jawaban semua Server Action, cocok untuk `useActionState`. */
export interface ActionState {
  error?: string;
  success?: string;
}

/**
 * Membungkus isi Server Action. Galat yang dikenal menjadi pesan untuk pengguna;
 * `redirect()` dan `notFound()` milik Next.js tetap diteruskan.
 */
export async function runAction(run: () => Promise<string | void>): Promise<ActionState> {
  try {
    const success = await run();
    return success ? { success } : {};
  } catch (error) {
    if (error instanceof AccessError) return { error: error.message };
    if (error instanceof ZodError) return { error: "Isian belum lengkap atau tidak sah. Periksa kembali." };
    if (error instanceof Error && "digest" in error) throw error;
    console.error(error);
    return { error: "Terjadi gangguan di server. Coba lagi sebentar lagi." };
  }
}
