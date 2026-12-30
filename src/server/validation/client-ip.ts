import { getPlatform } from "@/server/edge/platform";

/** Alamat yang ditambahkan proksi terdekat. Bagian sebelumnya dapat dipalsukan pengirim. */
export function clientIp(headers: Headers): string {
  return (getPlatform() ? headers.get("cf-connecting-ip") : headers.get("x-forwarded-for"))?.split(",").at(-1)?.trim() || "lokal";
}
