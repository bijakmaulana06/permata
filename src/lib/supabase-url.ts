import { z } from "zod";

/** Alamat dari tombol Connect di Supabase. Alamat lokal diterima untuk pengujian. */
export const supabaseUrlSchema = z
  .string()
  .trim()
  .max(500)
  .superRefine((value, context) => {
    const fail = (message: string) => context.addIssue({ code: "custom", message });
    if (value.includes("[YOUR-PASSWORD]")) return fail("Ganti [YOUR-PASSWORD] dengan kata sandi database Anda.");
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return fail("Alamat tidak terbaca. Bila kata sandi memuat tanda seperti @ atau #, ganti kata sandi database dengan huruf dan angka saja.");
    }
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return fail("Alamat harus diawali postgresql://. Alamat https:// adalah alamat API, bukan database.");
    if (!url.password) return fail("Alamat ini belum memuat kata sandi database.");
    if (url.hostname.endsWith(".supabase.com") && url.port !== "6543") return fail("Pilih Transaction pooler, yaitu alamat dengan port 6543.");
    if (/^db\..+\.supabase\.co$/.test(url.hostname) && url.port !== "6543") return fail("Ini alamat Direct connection. Pilih Transaction pooler, yaitu alamat dengan port 6543.");
  });
