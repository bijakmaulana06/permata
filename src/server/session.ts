import { auth } from "@/auth";
import type { Role } from "@/generated/prisma/client";
import { AccessError, type CurrentUser } from "./access";
import { getDb } from "./db";

/** Peran dan tanda sandbox selalu dibaca ulang dari database. */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  return getDb().user.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, role: true, isDemoSandbox: true },
  });
}

export async function requireUser(...roles: Role[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw new AccessError(401, "Silakan masuk terlebih dahulu.");
  if (roles.length > 0 && !roles.includes(user.role)) {
    throw new AccessError(403, "Peran Anda tidak memiliki akses ke bagian ini.");
  }
  return user;
}
