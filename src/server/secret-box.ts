import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

/**
 * AES-256-GCM. Kuncinya diturunkan dari AUTH_SECRET, sehingga salinan database saja
 * tidak cukup untuk membaca kunci layanan. `name` ikut diautentikasi agar nilai
 * satu isian tidak dapat dipindahkan ke isian lain.
 */
function deriveKey(secret: string): Buffer {
  return Buffer.from(hkdfSync("sha256", secret, "", "permata:pengaturan-layanan:v1", 32));
}

export function seal(secret: string, name: string, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret), iv);
  cipher.setAAD(Buffer.from(name));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `v1.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64url")}`;
}

/** Null bila nilainya rusak atau AUTH_SECRET sudah diganti. */
export function open(secret: string, name: string, sealed: string): string | null {
  const [version, payload] = sealed.split(".");
  if (version !== "v1" || !payload) return null;
  try {
    const raw = Buffer.from(payload, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(secret), raw.subarray(0, 12), { authTagLength: 16 });
    decipher.setAAD(Buffer.from(name));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}
