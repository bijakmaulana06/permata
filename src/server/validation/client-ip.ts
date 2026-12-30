/** Alamat yang ditambahkan proksi terdekat. Bagian sebelumnya dapat dipalsukan pengirim. Vercel menimpa seluruhnya. */
export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || "lokal";
}
