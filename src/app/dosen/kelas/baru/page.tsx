import type { Metadata } from "next";
import { CreateClassForm } from "@/components/dosen/class-forms";
import { PageHead } from "@/components/dosen/ui";
import { getLecturer } from "../../_lib/context";

export const metadata: Metadata = { title: "Buat kelas" };

export default async function NewClassPage() {
  await getLecturer();
  return (
    <>
      <PageHead title="Buat kelas">
        Tanggal pertemuan pertama menyusun jadwal 16 minggu. Semua tanggal dapat Anda ubah setelahnya.
      </PageHead>
      <CreateClassForm />
    </>
  );
}
