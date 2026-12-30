import "dotenv/config";
import { createDb } from "@/server/db-client";
import { isDemoEnabled } from "@/server/env";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/server/password";
import { ensureDemo } from "@/server/seed/demo";
import { importDeveloperConfig, readDeveloperConfig } from "@/server/seed/developer-config";
import { seedMaster } from "@/server/seed/master";
import { settingsSecret } from "@/server/settings";

/** Aman dijalankan berulang kali: hanya melengkapi yang belum ada. */
async function main() {
  const db = createDb();
  try {
    await seedMaster(db);
    console.log("Master rubrik siap.");

    if (isDemoEnabled()) {
      const created = await ensureDemo(db);
      console.log(created ? "Kelas Demo dibuat." : "Kelas Demo sudah ada, tidak diubah.");
    } else console.log("Mode Demo dimatikan.");

    const configPath = process.env.DEVELOPER_CONFIG;
    const config = configPath ? await readDeveloperConfig(configPath) : null;
    if (config) {
      const imported = await importDeveloperConfig(db, config, settingsSecret());
      console.log(imported ? "Konfigurasi Developer dipasang." : "Akun Developer sudah ada, konfigurasi tidak diubah.");
    }

    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      console.log("ADMIN_EMAIL atau ADMIN_PASSWORD kosong, akun koordinator nyata dilewati.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new Error(`ADMIN_PASSWORD harus sedikitnya ${MIN_PASSWORD_LENGTH} karakter.`);
    }
    const existing = await db.user.findUnique({ where: { email } });
    if (existing) {
      console.log("Akun koordinator sudah ada, tidak diubah.");
      return;
    }
    await db.user.create({
      data: {
        email,
        name: "Dosen Koordinator",
        role: "COORDINATOR_ADMIN",
        emailVerified: new Date(),
        passwordHash: await hashPassword(password),
      },
    });
    console.log("Akun koordinator dibuat.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
