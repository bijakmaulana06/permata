import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const KEY_LENGTH = 32;
const PARAMS = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 } satisfies ScryptOptions;
export const MIN_PASSWORD_LENGTH = 10;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, PARAMS, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

/** Tetap menghitung hash bila akun tidak ada, agar waktu respons tidak membocorkannya. */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? "").split("$");
  const isUsable = scheme === "scrypt" && Boolean(salt) && Boolean(key);
  const expected = isUsable ? Buffer.from(key, "base64") : Buffer.alloc(KEY_LENGTH);
  const actual = await derive(password, isUsable ? Buffer.from(salt, "base64") : Buffer.alloc(16));
  return isUsable && expected.length === actual.length && timingSafeEqual(actual, expected);
}
