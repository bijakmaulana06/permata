import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { Role } from "@/generated/prisma/enums";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db } from "@/server/db";
import { assertCoordinator } from "./coordinator";

export const USERS_PER_PAGE = 25;

export interface UserFilter {
  query?: string;
  role?: Role;
  page?: number;
}

export async function listUsers(db: Db, user: CurrentUser, { query = "", role, page = 1 }: UserFilter) {
  assertCoordinator(user);
  const text = query.trim().slice(0, 100);
  const where: Prisma.UserWhereInput = {
    isDemoSandbox: user.isDemoSandbox,
    // Akun Developer dikelola dari server, bukan dari halaman ini.
    role: role && role !== "DEVELOPER" ? role : { not: "DEVELOPER" },
    ...(text
      ? { OR: [{ name: { contains: text, mode: "insensitive" } }, { email: { contains: text, mode: "insensitive" } }] }
      : {}),
  };
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: [{ name: { sort: "asc", nulls: "last" } }, { email: "asc" }],
      skip: (page - 1) * USERS_PER_PAGE,
      take: USERS_PER_PAGE,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        _count: { select: { enrollments: { where: { isActive: true } }, teaching: true } },
      },
    }),
  ]);
  return { total, users };
}

export const roleChangeSchema = z.object({ userId: z.string().min(1).max(100), role: z.enum(Role).exclude(["DEVELOPER"]) });

/** Mengubah peran akun nyata. Sedikitnya satu Dosen Koordinator nyata selalu tersisa. */
export async function setUserRole(db: Db, actor: CurrentUser, raw: z.input<typeof roleChangeSchema>) {
  assertCoordinator(actor);
  if (actor.isDemoSandbox) throw new AccessError(403, "Peran tidak dapat diubah dalam Mode Demo.");
  const { userId, role } = roleChangeSchema.parse(raw);

  return db.$transaction(async (tx) => {
    // Bergiliran, supaya dua koordinator tidak saling menurunkan pada saat yang sama.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727017)`;
    const stillCoordinator = await tx.user.count({
      where: { id: actor.id, role: "COORDINATOR_ADMIN", isDemoSandbox: false },
    });
    if (!stillCoordinator) throw new AccessError(403, "Bagian ini hanya untuk Dosen Koordinator.");

    const target = await tx.user.findFirst({ where: { id: userId, isDemoSandbox: false, role: { not: "DEVELOPER" } } });
    if (!target) throw new AccessError(404, "Pengguna tidak ditemukan.");
    if (target.role === "COORDINATOR_ADMIN" && role !== "COORDINATOR_ADMIN") {
      const others = await tx.user.count({
        where: { role: "COORDINATOR_ADMIN", isDemoSandbox: false, id: { not: target.id } },
      });
      if (others === 0) {
        throw new AccessError(409, "Ini satu-satunya Dosen Koordinator. Tetapkan koordinator lain terlebih dahulu.");
      }
    }
    return tx.user.update({
      where: { id: target.id },
      data: { role },
      select: { id: true, name: true, email: true, role: true },
    });
  });
}
