import { SETTING_KEYS, type SettingKey } from "@/lib/service-settings";
import { settingsSecret } from "./auth-secret";
import { getDb, type Db } from "./db";
import { getEnv, type Env } from "./env";
import { open } from "./secret-box";

export { settingsSecret };

export interface StoredSettings {
  values: Partial<Record<SettingKey, string>>;
  /** Tersimpan tetapi tidak terbaca, biasanya karena AUTH_SECRET diganti. */
  unreadable: SettingKey[];
}

export async function readStored(db: Db, secret = settingsSecret()): Promise<StoredSettings> {
  const rows = await db.serviceSetting.findMany({ where: { key: { in: [...SETTING_KEYS] } } });
  const stored: StoredSettings = { values: {}, unreadable: [] };
  for (const row of rows) {
    const key = row.key as SettingKey;
    const value = open(secret, key, row.value);
    if (value === null) stored.unreadable.push(key);
    else stored.values[key] = value;
  }
  return stored;
}

/** Isian halaman Developer mengalahkan `.env`. */
export async function loadSettings(db: Db): Promise<Env> {
  return { ...getEnv(), ...(await readStored(db)).values };
}

const TTL = 15_000;
// Disimpan di `globalThis` karena Next.js dapat memuat modul ini lebih dari sekali.
// Yang disimpan nilainya, bukan Promise: Promise yang gagal tidak boleh dipakai permintaan berikutnya.
const store = globalThis as unknown as { permataSettings?: { at: number; value: Env } };

/** Pengaturan yang berlaku sekarang. Disimpan sebentar karena dibaca pada hampir setiap permintaan. */
export async function getSettings(): Promise<Env> {
  const cached = store.permataSettings;
  if (cached && Date.now() - cached.at < TTL) return cached.value;
  const at = Date.now();
  const value = await loadSettings(getDb());
  store.permataSettings = { at, value };
  return value;
}

export function forgetSettings() {
  store.permataSettings = undefined;
}
