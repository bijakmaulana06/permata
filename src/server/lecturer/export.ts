import ExcelJS from "exceljs";
import type { CurrentUser } from "@/server/access";
import { AccessError } from "@/server/access";
import { getStaffClass } from "@/server/class-access";
import type { Db } from "@/server/db";
import { formatWibShort } from "./format";
import { getEditableClass, listActiveStudents, notify } from "./scope";

export type Cell = string | number | null;
export interface Table {
  name: string;
  header: string[];
  rows: Cell[][];
}

const RESULT_LABEL = {
  WAITING_LECTURER: "Menunggu Dosen",
  WAITING_PEER: "Menunggu Sejawat",
  PROVISIONAL: "Sementara",
  FINAL: "Final",
} as const;
const WORK_LABEL = {
  DRAFT: "Draf",
  SUBMITTED: "Menunggu penilaian",
  REVISION_REQUESTED: "Perlu perbaikan",
  EMERGENCY_REVISION: "Wajib Revisi Darurat",
  PASSED: "Boleh lanjut",
} as const;

const toNumber = (value: { toString(): string } | null | undefined) => (value == null ? null : Number(value));

/** Seluruh nilai satu kelas dalam empat tabel. Tabel pertama menjadi isi CSV. */
export async function buildGradeTables(db: Db, user: CurrentUser, classId: string) {
  const classroom = await getStaffClass(db, user, classId);
  const students = await listActiveStudents(db, classId);
  const studentIds = students.map((student) => student.id);
  const [stages, skills, units, teams, portfolios] = await Promise.all([
    db.stage.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: { results: { where: { studentId: { in: studentIds } } } },
    }),
    db.skill.findMany({ orderBy: { order: "asc" } }),
    db.unit.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: { readiness: { where: { userId: { in: studentIds } } } },
    }),
    db.team.findMany({
      where: { classId },
      orderBy: { number: "asc" },
      include: {
        works: {
          include: {
            evaluations: { orderBy: { round: "desc" }, include: { scores: { include: { indicator: true } } } },
            validations: { orderBy: { submittedAt: "desc" } },
          },
        },
      },
    }),
    db.uasPortfolio.findMany({ where: { classId, studentId: { in: studentIds } }, include: { items: true } }),
  ]);
  const identity = (student: (typeof students)[number]): Cell[] => [
    student.studentNumber,
    student.name,
    student.email,
    student.team?.name ?? null,
  ];
  const identityHeader = ["NIM", "Nama", "Email", "Tim"];
  const workOf = (teamId: string | undefined, stageId: string) =>
    teams.find((team) => team.id === teamId)?.works.find((work) => work.stageId === stageId);

  const recap: Table = {
    name: "Rekap nilai",
    header: [
      ...identityHeader,
      "Unit Siap",
      ...stages.flatMap((stage) => [
        ...skills.flatMap((skill) => [`T${stage.number} ${skill.name}`, `T${stage.number} ${skill.name}: status`]),
        `T${stage.number} Capaian tim (%)`,
        `T${stage.number} Status tim`,
      ]),
      "Portofolio UAS",
      "Butir UAS selesai",
    ],
    rows: students.map((student) => {
      const portfolio = portfolios.find((row) => row.studentId === student.id);
      return [
        ...identity(student),
        units.filter((unit) => unit.readiness.some((row) => row.userId === student.id && row.isReady)).length,
        ...stages.flatMap((stage) => {
          const work = workOf(student.team?.id, stage.id);
          return [
            ...skills.flatMap((skill) => {
              const result = stage.results.find((row) => row.studentId === student.id && row.skillKey === skill.key);
              return [toNumber(result?.finalScore), RESULT_LABEL[result?.status ?? "WAITING_LECTURER"]];
            }),
            work?.evaluations[0]?.percent ?? null,
            work ? WORK_LABEL[work.status] : "Belum mulai",
          ];
        }),
        portfolio?.submittedAt ? "Terkirim" : portfolio ? "Belum dikirim" : "Belum mulai",
        portfolio?.items.filter((item) => item.isComplete).length ?? 0,
      ];
    }),
  };

  const detail: Table = {
    name: "Rincian 4C",
    header: [
      ...identityHeader,
      "Tahap",
      "Keterampilan",
      "Dosen",
      "Sejawat",
      "Jumlah sejawat",
      "Diri",
      "Skor akhir",
      "Target",
      "Memenuhi target",
      "Status",
      "Ditetapkan Dosen",
    ],
    rows: students.flatMap((student) =>
      stages.flatMap((stage) =>
        skills.map((skill) => {
          const result = stage.results.find((row) => row.studentId === student.id && row.skillKey === skill.key);
          return [
            ...identity(student),
            stage.number,
            skill.name,
            toNumber(result?.lecturerAvg),
            toNumber(result?.peerAvg),
            result?.peerCount ?? 0,
            toNumber(result?.selfAvg),
            toNumber(result?.finalScore),
            Number(stage.target),
            result?.metTarget == null ? null : result.metTarget ? "Ya" : "Belum",
            RESULT_LABEL[result?.status ?? "WAITING_LECTURER"],
            result?.finalizedAt ? formatWibShort(result.finalizedAt) : null,
          ];
        }),
      ),
    ),
  };

  const gates: Table = {
    name: "Evaluasi tahap tim",
    header: [
      "Tim",
      "Produk",
      "Tahap",
      "Status",
      "Putaran",
      "Indikator 1",
      "Indikator 2",
      "Indikator 3",
      "Indikator 4",
      "Indikator 5",
      "Capaian (%)",
      "Boleh lanjut",
      "Dinilai",
      "Validasi Dosen (%)",
      "Validasi Guru Mitra (%)",
    ],
    rows: teams.flatMap((team) =>
      stages.flatMap((stage) => {
        const work = team.works.find((row) => row.stageId === stage.id);
        if (!work) return [];
        const percentOf = (kind: "LECTURER" | "PARTNER_TEACHER") =>
          toNumber(work.validations.find((row) => row.kind === kind)?.percent);
        const base: Cell[] = [team.name, team.productTitle, stage.number, WORK_LABEL[work.status]];
        const validation: Cell[] = [percentOf("LECTURER"), percentOf("PARTNER_TEACHER")];
        if (work.evaluations.length === 0) {
          return [[...base, null, null, null, null, null, null, null, null, null, ...validation]];
        }
        return work.evaluations.toReversed().map((evaluation) => [
          ...base,
          evaluation.round,
          ...[1, 2, 3, 4, 5].map((order) => evaluation.scores.find((s) => s.indicator.order === order)?.score ?? null),
          evaluation.percent,
          evaluation.passed ? "Ya" : "Belum",
          formatWibShort(evaluation.decidedAt),
          ...validation,
        ]);
      }),
    ),
  };

  const readiness: Table = {
    name: "Kesiapan unit",
    header: [...identityHeader, ...units.map((unit) => `Unit ${unit.number}`)],
    rows: students.map((student) => [
      ...identity(student),
      ...units.map((unit) => {
        const row = unit.readiness.find((item) => item.userId === student.id);
        if (!row?.isReady) return "Belum Siap";
        const topics = [
          ...row.reinforcementSegments.map((order) => `Segmen ${order}`),
          ...(row.closingNeedsGuidance ? ["Soal Penutup"] : []),
        ];
        return topics.length > 0 ? `Siap, Perlu Penguatan ${topics.join(", ")}` : "Siap";
      }),
    ]),
  };

  return { classroom, tables: [recap, detail, gates, readiness] };
}

/**
 * Teks yang dimulai dengan =, +, -, @, tab, atau baris baru dapat dijalankan
 * sebagai rumus oleh aplikasi spreadsheet. Tanda petik tunggal menahannya.
 */
export function guardFormula(value: string): string {
  return /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/.test(value) ? `'${value}` : value;
}

function csvCell(cell: Cell): string {
  if (cell === null) return "";
  if (typeof cell === "number") return String(cell);
  return `"${guardFormula(cell).replaceAll('"', '""')}"`;
}

/** UTF-8 dengan BOM supaya Excel membaca huruf dengan benar. */
export function toCsv(table: Table): string {
  return `\uFEFF${[table.header, ...table.rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

export async function toXlsx(tables: readonly Table[]): Promise<Uint8Array<ArrayBuffer>> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Permata";
  for (const table of tables) {
    const sheet = workbook.addWorksheet(table.name, { views: [{ state: "frozen", xSplit: 2, ySplit: 1 }] });
    sheet.addRow(table.header).font = { bold: true };
    for (const row of table.rows) {
      sheet.addRow(row.map((cell) => (typeof cell === "string" ? guardFormula(cell) : cell)));
    }
    sheet.columns.forEach((column, i) => {
      const widest = Math.max(table.header[i].length, ...table.rows.map((row) => String(row[i] ?? "").length));
      column.width = Math.min(44, widest + 2);
    });
  }
  return new Uint8Array(await workbook.xlsx.writeBuffer());
}

/** Nama berkas aman untuk header unduhan. */
export function exportFileName(className: string, extension: "csv" | "xlsx", now = new Date()): string {
  const slug = className
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `rekap-nilai-${slug || "kelas"}-${now.toISOString().slice(0, 10)}.${extension}`;
}

// ───────────────────────── Portofolio UAS ─────────────────────────

export async function getGradeOverview(db: Db, user: CurrentUser, classId: string) {
  const { classroom, tables } = await buildGradeTables(db, user, classId);
  const students = await listActiveStudents(db, classId);
  const portfolios = await db.uasPortfolio.findMany({
    where: { classId, studentId: { in: students.map((student) => student.id) } },
    include: { items: { orderBy: { order: "asc" } } },
  });
  return {
    classroom,
    studentCount: students.length,
    recap: tables[0],
    portfolios: students.map((student) => {
      const portfolio = portfolios.find((row) => row.studentId === student.id);
      return {
        studentId: student.id,
        name: student.name,
        portfolio: portfolio
          ? {
              id: portfolio.id,
              submittedAt: portfolio.submittedAt,
              reopenedAt: portfolio.reopenedAt,
              reflection: portfolio.reflection,
              externalUrl: portfolio.externalUrl,
              done: portfolio.items.filter((item) => item.isComplete).length,
              total: portfolio.items.length,
            }
          : null,
      };
    }),
  };
}

export async function reopenPortfolio(
  db: Db,
  user: CurrentUser,
  classId: string,
  portfolioId: string,
  now = new Date(),
) {
  await getEditableClass(db, user, classId);
  await db.$transaction(async (tx) => {
    const reopened = await tx.uasPortfolio.updateManyAndReturn({
      where: { id: portfolioId, classId, submittedAt: { not: null } },
      data: { submittedAt: null, reopenedAt: now },
    });
    if (reopened.length === 0) throw new AccessError(409, "Portofolio ini belum dikirim atau sudah dibuka kembali.");
    await notify(tx, [reopened[0].studentId], {
      title: "Portofolio UAS dibuka kembali",
      body: "Dosen membuka portofolio Anda. Perbarui isinya, lalu kirim ulang.",
      href: "/mahasiswa/portofolio",
    });
  });
}
