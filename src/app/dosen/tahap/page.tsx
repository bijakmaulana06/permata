import { redirectToClass } from "../_lib/context";

/** Tujuan tautan pemberitahuan yang tidak menyebut kelas. */
export default async function StageShortcut() {
  return redirectToClass("evaluasi");
}
