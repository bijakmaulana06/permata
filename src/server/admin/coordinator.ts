import { AccessError, type CurrentUser } from "@/server/access";

export function assertCoordinator(user: CurrentUser) {
  if (user.role !== "COORDINATOR_ADMIN") {
    throw new AccessError(403, "Bagian ini hanya untuk Dosen Koordinator.");
  }
}
