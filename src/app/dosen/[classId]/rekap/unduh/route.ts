import { getDb } from "@/server/db";
import { respond } from "@/server/http";
import { buildGradeTables, exportFileName, toCsv, toXlsx } from "@/server/lecturer/export";
import { idSchema } from "@/server/lecturer/scope";
import { requireUser } from "@/server/session";

/** Unduhan rekap nilai. `?format=csv` untuk satu tabel, selain itu buku kerja XLSX. */
export async function GET(request: Request, { params }: { params: Promise<{ classId: string }> }) {
  return respond(async () => {
    const user = await requireUser("LECTURER", "COORDINATOR_ADMIN");
    const classId = idSchema.parse((await params).classId);
    const isCsv = new URL(request.url).searchParams.get("format") === "csv";
    const { classroom, tables } = await buildGradeTables(getDb(), user, classId);
    const body = isCsv ? toCsv(tables[0]) : await toXlsx(tables);
    return new Response(body, {
      headers: {
        "Content-Type": isCsv
          ? "text/csv; charset=utf-8"
          : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${exportFileName(classroom.name, isCsv ? "csv" : "xlsx")}"`,
        "Cache-Control": "private, no-store",
      },
    });
  });
}
