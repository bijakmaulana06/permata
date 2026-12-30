import { redirect } from "next/navigation";

/** Koordinator langsung menghadap antrean yang menunggu keputusan. */
export default function AdminPage() {
  redirect("/admin/cerita");
}
