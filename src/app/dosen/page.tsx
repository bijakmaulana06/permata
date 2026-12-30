import { redirectToClass } from "./_lib/context";

/** Satu kelas aktif langsung dibuka; selain itu Dosen memilih dari daftar. */
export default async function LecturerHome() {
  return redirectToClass("kesiapan");
}
