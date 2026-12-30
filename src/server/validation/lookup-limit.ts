import { createRateLimiter } from "@/server/rate-limit";

/** Pencarian token per alamat IP. Longgar untuk satu sekolah, terlalu sempit untuk menebak token. */
const allow = createRateLimiter("token-validasi", 120, 10 * 60_000);

export const allowTokenLookup = (ip: string) => allow(ip);
export const TOO_MANY_LOOKUPS = "Terlalu banyak permintaan dari jaringan ini. Tunggu 10 menit, lalu coba lagi.";
