import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/** Klien biasa untuk satu database. Dipakai Docker, seed, dan skrip. */
export function createDb(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL belum diatur.");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
