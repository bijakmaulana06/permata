import { redirect } from "next/navigation";
import { cache } from "react";
import { homePathFor } from "@/lib/home-path";
import { getCurrentUser } from "@/server/session";

/** Dipanggil layout dan setiap halaman, karena layout tidak dirender ulang saat berpindah halaman. */
export const requireCoordinatorPage = cache(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.role !== "COORDINATOR_ADMIN") redirect(homePathFor(user.role));
  return user;
});
