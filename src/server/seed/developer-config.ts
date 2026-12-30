import { readFile } from "node:fs/promises";
import { z } from "zod";
import { SETTING_KEYS } from "@/lib/service-settings";
import type { Db } from "@/server/db";
import { open } from "@/server/secret-box";

/** Isi berkas konfigurasi pada image pribadi. Nilai layanan tetap terenkripsi dengan AUTH_SECRET. */
export const developerConfigSchema = z.object({
  accounts: z.array(z.object({ email: z.email(), name: z.string().nullable(), passwordHash: z.string().nullable() })).min(1),
  settings: z.array(z.object({ key: z.enum(SETTING_KEYS), value: z.string() })),
});
export type DeveloperConfig = z.infer<typeof developerConfigSchema>;

export async function exportDeveloperConfig(db: Db): Promise<DeveloperConfig> {
  return developerConfigSchema.parse({
    accounts: await db.user.findMany({
      where: { role: "DEVELOPER" },
      select: { email: true, name: true, passwordHash: true },
    }),
    settings: await db.serviceSetting.findMany({ select: { key: true, value: true }, orderBy: { key: "asc" } }),
  });
}

/** Hanya mengisi database yang belum punya Developer, sehingga perubahan di server tidak pernah ditimpa. */
export async function importDeveloperConfig(db: Db, config: DeveloperConfig, secret: string): Promise<boolean> {
  if ((await db.user.count({ where: { role: "DEVELOPER" } })) > 0) return false;
  const broken = config.settings.filter(({ key, value }) => open(secret, key, value) === null);
  if (broken.length > 0) {
    throw new Error("AUTH_SECRET di .env bukan pasangan image ini, jadi kunci layanan tidak terbaca.");
  }
  await db.$transaction([
    db.user.createMany({
      data: config.accounts.map((account) => ({ ...account, role: "DEVELOPER" as const, emailVerified: new Date() })),
    }),
    db.serviceSetting.createMany({ data: config.settings, skipDuplicates: true }),
  ]);
  return true;
}

export async function readDeveloperConfig(path: string): Promise<DeveloperConfig | null> {
  try {
    return developerConfigSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}
