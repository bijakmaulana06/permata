import { redirect } from "next/navigation";

export default async function ClassHome({ params }: { params: Promise<{ classId: string }> }) {
  redirect(`/dosen/${(await params).classId}/kesiapan`);
}
