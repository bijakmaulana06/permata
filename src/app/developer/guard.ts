import { redirect } from "next/navigation";
import { cache } from "react";
import { homePathFor } from "@/lib/home-path";
import { getCurrentUser } from "@/server/session";

/** Dipanggil layout dan halaman, karena layout tidak dirender ulang saat berpindah halaman. */
export const requireDeveloperPage = cache(async () => {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  if (user.role !== "DEVELOPER" || user.isDemoSandbox) redirect(homePathFor(user.role));
  return user;
});
