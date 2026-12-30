import ExcelJS from "exceljs";
import { PACKAGE_SLUG, TOOLKIT, type ToolkitSlug } from "@/components/publik/perangkat";
import { STAGE_TARGETS } from "@/lib/pedagogy-rules";
import type { Db } from "@/server/db";
import { MEETINGS, STAGES } from "@/server/seed/content";
import { createDocx, type DocxBlock } from "./docx";
import { createZip } from "./zip";

const HEADER = "Model Permata. Draf untuk disesuaikan dengan mata kuliah Anda.";
const MIME = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  zip: "application/zip",
} as const;

export interface ToolkitFile {
  fileName: string;
  contentType: string;
  data: Buffer;
}

const decimal = (value: number) => value.toLocaleString("id-ID", { minimumFractionDigits: 1 });
const blankRows = (count: number, columns: number) => Array.from({ length: count }, () => Array<string>(columns).fill(""));

const identity = (rows: string[]): DocxBlock => ({
  type: "table",
  widths: [32, 68],
  rows: [["Identitas", "Isian"], ...rows.map((label) => [label, ""])],
});

async function buildRps(db: Db): Promise<Buffer> {
  const phases = await db.syntaxPhase.findMany({ orderBy: { number: "asc" } });
  return createDocx({
    title: "Kerangka RPS Model Permata",
    header: HEADER,
    landscape: true,
    blocks: [
      { type: "h1", text: "Kerangka RPS Model Permata" },
      {
        type: "note",
        text: "Kerangka ini memakai mata kuliah Pengembangan Bahan Ajar Inovatif Sekolah Dasar sebagai contoh. Ganti bagian yang tidak sesuai dengan kurikulum program studi Anda.",
      },
      identity(["Mata kuliah", "Kode dan bobot SKS", "Semester", "Dosen pengampu", "Capaian pembelajaran lulusan", "Capaian pembelajaran mata kuliah"]),
      { type: "h2", text: "Alur setiap pertemuan" },
      {
        type: "table",
        widths: [20, 18, 31, 31],
        rows: [
          ["Fase", "Waktu", "Peran dosen", "Peran mahasiswa"],
          ...phases.map((phase) => [`${phase.number}. ${phase.name}`, phase.duration, phase.lecturerRole, phase.studentRole]),
        ],
      },
      { type: "h2", text: "Tahap proyek dan syarat lanjut" },
      {
        type: "table",
        widths: [20, 25, 15, 40],
        rows: [
          ["Tahap", "Luaran", "Target 4C", "Syarat lanjut"],
          ...STAGES.map((stage) => [
            `${stage.number}. ${stage.name}`,
            stage.deliverable,
            decimal(STAGE_TARGETS[stage.number]),
            stage.requirement,
          ]),
        ],
      },
      { type: "h2", text: "Rencana 16 pertemuan" },
      {
        type: "table",
        widths: [6, 22, 26, 30, 16],
        rows: [
          ["Ke", "Topik", "Tujuan", "Kegiatan", "Luaran"],
          ...MEETINGS.map((meeting) => [
            String(meeting.number),
            meeting.title,
            meeting.objective,
            meeting.activities.map((activity) => `${activity.label}: ${activity.description}.`).join("\n"),
            meeting.output,
          ]),
        ],
      },
      { type: "h2", text: "Penilaian" },
      {
        type: "list",
        items: [
          "Skor akhir 4C terdiri atas 60% skor dosen dan 40% rata-rata skor sejawat satu tim.",
          "Tim melanjutkan ke tahap berikutnya bila ketercapaian sedikitnya 70% dan tidak ada skor 1.",
          "Kelas mencapai target bila sedikitnya 75% mahasiswa memenuhi target tahap.",
        ],
      },
      { type: "h2", text: "Referensi" },
      { type: "p", text: "Tuliskan referensi yang Anda pakai di sini." },
    ],
  });
}

function buildLkm(): Buffer {
  return createDocx({
    title: "Lembar Kerja Mahasiswa Model Permata",
    header: HEADER,
    blocks: [
      { type: "h1", text: "Lembar kerja mahasiswa" },
      { type: "note", text: "Satu lembar untuk satu tim pada satu tatap muka 150 menit." },
      identity(["Pertemuan dan topik", "Nama tim", "Anggota dan perannya", "Tujuan pertemuan"]),
      { type: "h2", text: "Mengurai kesulitan (40 menit)" },
      { type: "p", text: "Pilih satu soal segmen yang paling sering keliru, lalu jelaskan kepada teman satu tim." },
      {
        type: "table",
        widths: [34, 33, 33],
        minHeight: 1100,
        rows: [["Yang membingungkan", "Penjelasan dengan kata sendiri", "Contoh di kelas SD"], ...blankRows(2, 3)],
      },
      { type: "h2", text: "Memecahkan masalah (80 menit)" },
      {
        type: "list",
        items: [
          "Tuliskan kebutuhan siswa yang akan dijawab dan data yang mendukungnya.",
          "Bandingkan sedikitnya dua pilihan rancangan sebelum memutuskan.",
          "Buat satu bagian yang dapat dicoba tim lain sebelum waktu berakhir.",
        ],
      },
      {
        type: "table",
        widths: [28, 36, 36],
        minHeight: 1200,
        rows: [
          ["Pertanyaan", "Pilihan A", "Pilihan B"],
          ["Apa yang dilakukan siswa?", "", ""],
          ["Apa kelebihannya?", "", ""],
          ["Apa risikonya?", "", ""],
          ["Keputusan tim dan alasannya", "", ""],
        ],
      },
      { type: "h2", text: "Menyajikan karya (30 menit)" },
      {
        type: "table",
        widths: [30, 35, 35],
        minHeight: 1000,
        rows: [["Tim pemberi masukan", "Pujian yang spesifik", "Saran yang dapat dikerjakan"], ...blankRows(2, 3)],
      },
      { type: "h2", text: "Tindak lanjut" },
      {
        type: "table",
        widths: [50, 25, 25],
        minHeight: 600,
        rows: [["Perbaikan", "Penanggung jawab", "Selesai pada"], ...blankRows(3, 3)],
      },
    ],
  });
}

const buildTpack = () =>
  createDocx({
    title: "Lembar Alasan TPACK",
    header: HEADER,
    blocks: [
      { type: "h1", text: "Lembar alasan TPACK" },
      { type: "note", text: "Isi satu lembar untuk setiap keputusan penting pada produk tim." },
      identity(["Nama tim", "Tahap", "Bagian produk yang diputuskan", "Kelas dan ciri siswa"]),
      { type: "h2", text: "Alasan keputusan" },
      {
        type: "table",
        widths: [18, 37, 45],
        minHeight: 1700,
        rows: [
          ["Unsur", "Pertanyaan penuntun", "Alasan tim dan buktinya"],
          ["Isi", "Bagian mana yang paling sulit bagi siswa? Apakah istilah dan contohnya benar?", ""],
          ["Pedagogi", "Kegiatan apa yang membantu siswa memahaminya? Mengapa urutannya demikian?", ""],
          ["Teknologi", "Apa yang dapat dilakukan siswa dengan alat ini yang sulit dilakukan tanpanya?", ""],
        ],
      },
      { type: "h2", text: "Keterpaduan" },
      { type: "p", text: "Bila teknologinya diganti kertas, bagian mana yang hilang? Bila tidak ada yang hilang, pertimbangkan alat yang lebih sederhana." },
      { type: "table", widths: [100], minHeight: 1700, rows: [["Jawaban tim"], [""]] },
      { type: "h2", text: "Contoh isian" },
      {
        type: "table",
        widths: [18, 82],
        rows: [
          ["Unsur", "Contoh untuk topik penguapan, kelas IV"],
          ["Isi", "Siswa sering mengira genangan air meresap seluruhnya ke tanah. Contoh memakai lantai semen agar penguapan lebih mudah diamati."],
          ["Pedagogi", "Siswa mengamati dulu, baru membaca istilahnya, karena istilah lebih mudah diingat setelah ada pengalaman."],
          ["Teknologi", "Cukup kapur dan jam dinding. Foto dari ponsel guru dipakai untuk membandingkan awal dan akhir."],
        ],
      },
    ],
  });

const buildAiNotes = () =>
  createDocx({
    title: "Lembar Catatan Penggunaan AI",
    header: HEADER,
    landscape: true,
    blocks: [
      { type: "h1", text: "Lembar catatan penggunaan AI" },
      { type: "note", text: "Lampirkan pada setiap draf. Catat juga bantuan yang hasilnya sudah disunting." },
      identity(["Nama tim", "Tahap dan versi draf"]),
      {
        type: "table",
        widths: [15, 22, 25, 25, 13],
        minHeight: 1100,
        rows: [["Alat", "Bagian yang dibantu", "Permintaan yang diberikan", "Cara tim memeriksa", "Pemeriksa"], ...blankRows(4, 5)],
      },
      { type: "h2", text: "Sebelum menyerahkan" },
      {
        type: "list",
        items: [
          "Fakta, angka, dan kutipan sudah dicocokkan dengan sumber asli.",
          "Bahasa sudah disesuaikan dengan usia siswa dan dibaca keras-keras.",
          "Tidak ada data pribadi siswa, guru, atau sekolah yang dimasukkan ke alat AI.",
          "Bila tim tidak memakai AI, tuliskan hal itu pada baris pertama.",
        ],
      },
    ],
  });

const buildVideoScript = () =>
  createDocx({
    title: "Templat Naskah Video Bersegmen",
    header: HEADER,
    landscape: true,
    blocks: [
      { type: "h1", text: "Naskah video bersegmen" },
      { type: "note", text: "Durasi keseluruhan 8 sampai 12 menit. Setiap segmen memuat satu gagasan dan ditutup satu soal." },
      identity(["Unit dan topik", "Tujuan belajar", "Durasi keseluruhan"]),
      ...[1, 2, 3, 4].flatMap((n): DocxBlock[] => [
        { type: "h2", text: `Segmen ${n}` },
        {
          type: "table",
          widths: [25, 75],
          minHeight: 560,
          rows: [
            ["Unsur", "Isian"],
            ["Judul dan durasi", ""],
            ["Satu gagasan utama", ""],
            ["Narasi", ""],
            ["Gambar atau teks di layar", ""],
            ["Soal dan tiga pilihan", ""],
            ["Umpan balik jawaban benar", ""],
            ["Petunjuk jawaban keliru, tanpa membuka kunci", ""],
          ],
        },
      ]),
      { type: "h2", text: "Soal penutup" },
      { type: "table", widths: [25, 75], minHeight: 560, rows: [["Unsur", "Isian"], ["Soal", ""], ["Umpan balik", ""]] },
      { type: "h2", text: "Versi tanpa internet" },
      {
        type: "list",
        items: [
          "Transkrip setiap segmen tersedia dalam satu atau dua halaman cetak.",
          "Soal segmen dapat dijawab lewat pesan singkat atau kertas.",
          "Berkas video berukuran kecil dapat disalin di kampus.",
        ],
      },
    ],
  });

async function buildValidation(db: Db): Promise<Buffer> {
  const aspects = await db.validationAspect.findMany({ orderBy: { order: "asc" } });
  return createDocx({
    title: "Lembar Validasi Guru Mitra",
    header: HEADER,
    blocks: [
      { type: "h1", text: "Lembar validasi guru mitra" },
      { type: "note", text: "Skor 1 kurang, 2 cukup, 3 baik, 4 sangat baik. Setiap aspek perlu diberi skor." },
      identity(["Nama guru dan sekolah", "Nama tim", "Judul produk dan kelas sasaran", "Tanggal"]),
      {
        type: "table",
        widths: [22, 38, 10, 30],
        minHeight: 700,
        rows: [["Aspek", "Yang diperiksa", "Skor", "Saran"], ...aspects.map((aspect) => [aspect.name, aspect.description, "", ""])],
      },
      { type: "h2", text: "Keselamatan siswa" },
      { type: "p", text: "☐ Terdapat kesalahan materi yang membahayakan siswa. Bila dicentang, produk wajib direvisi berapa pun skornya." },
      { type: "table", widths: [100], minHeight: 900, rows: [["Jelaskan bagian yang membahayakan"], [""]] },
      { type: "h2", text: "Membaca hasil" },
      { type: "p", text: "Persentase kelayakan = jumlah skor dibagi 28, lalu dikali 100%." },
      {
        type: "table",
        widths: [35, 65],
        rows: [
          ["Persentase", "Kategori"],
          ["85% sampai 100%", "Sangat layak"],
          ["70% sampai di bawah 85%", "Layak dengan revisi kecil"],
          ["55% sampai di bawah 70%", "Cukup layak dan perlu revisi"],
          ["Di bawah 55%", "Belum layak"],
        ],
      },
    ],
  });
}

const INK = "FF16181D";
const HEAD_FILL = "FFE9EFEB";
const INPUT_FILL = "FFFFF8E6";

/** Rubrik dibaca dari database, sehingga suntingan Dosen Koordinator ikut terbawa. */
async function buildRubric(db: Db): Promise<Buffer> {
  const skills = await db.skill.findMany({
    orderBy: { order: "asc" },
    include: { indicators: { orderBy: { order: "asc" } }, levels: { orderBy: { score: "asc" } } },
  });
  const book = new ExcelJS.Workbook();
  book.creator = "Model Permata";
  const border = { style: "thin", color: { argb: "FFD0CBC1" } } as const;
  const styleHead = (row: ExcelJS.Row) => {
    row.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: INK } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEAD_FILL } };
      cell.border = { bottom: border };
      cell.alignment = { vertical: "middle", wrapText: true };
    });
    row.height = 32;
  };

  const rubric = book.addWorksheet("Rubrik", { views: [{ state: "frozen", ySplit: 3 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToHeight: 0 } });
  rubric.columns = [{ width: 20 }, { width: 34 }, { width: 34 }, { width: 34 }, { width: 34 }];
  rubric.addRow(["Rubrik 4C Model Permata"]).font = { bold: true, size: 16 };
  rubric.addRow([HEADER]);
  styleHead(rubric.addRow(["Keterampilan", ...(skills[0]?.levels ?? []).map((level) => `${level.score}. ${level.label}`)]));
  for (const skill of skills) {
    const row = rubric.addRow([skill.name, ...skill.levels.map((level) => level.descriptor)]);
    row.alignment = { wrapText: true, vertical: "top" };
    row.getCell(1).font = { bold: true };
    row.height = 76;
  }

  const sheet = book.addWorksheet("Penilaian", { views: [{ state: "frozen", ySplit: 5 }], pageSetup: { orientation: "landscape", fitToPage: true, fitToHeight: 0 } });
  sheet.columns = [{ width: 18 }, { width: 27 }, { width: 56 }, { width: 12 }, { width: 15 }, { width: 12 }];
  sheet.addRow(["Lembar penilaian satu mahasiswa pada satu tahap"]).font = { bold: true, size: 16 };
  sheet.addRow(["Nama mahasiswa", "", "Tahap (1 sampai 4)", 1]);
  sheet.addRow(["Isi sel berwarna kuning. Skor sejawat adalah rata-rata skor rekan satu tim. Skor diri hanya untuk refleksi."]);
  sheet.addRow([]);
  styleHead(sheet.addRow(["Keterampilan", "Indikator", "Yang diamati", "Skor dosen", "Skor sejawat", "Skor diri"]));
  const input = (cell: ExcelJS.Cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INPUT_FILL } };
    cell.border = { top: border, bottom: border, left: border, right: border };
  };
  input(sheet.getCell("B2"));
  input(sheet.getCell("D2"));
  sheet.getCell("D2").dataValidation = { type: "list", allowBlank: false, formulae: ['"1,2,3,4"'] };

  const ranges: { name: string; from: number; to: number }[] = [];
  for (const skill of skills) {
    const from = sheet.rowCount + 1;
    skill.indicators.forEach((indicator, i) => {
      const row = sheet.addRow([i === 0 ? skill.name : "", indicator.name, indicator.description]);
      row.alignment = { wrapText: true, vertical: "top" };
      row.getCell(1).font = { bold: true };
      row.height = 32;
      for (const column of [4, 5, 6]) {
        const cell = row.getCell(column);
        input(cell);
        cell.dataValidation = {
          type: "decimal",
          operator: "between",
          allowBlank: true,
          formulae: [1, 4],
          showErrorMessage: true,
          errorTitle: "Skor tidak sah",
          error: "Isi skor antara 1 dan 4.",
        };
      }
    });
    ranges.push({ name: skill.name, from, to: sheet.rowCount });
  }

  sheet.addRow([]);
  styleHead(sheet.addRow(["Hasil", "Skor akhir (60% dosen + 40% sejawat)", "Keterangan", "Target"]));
  for (const { name, from, to } of ranges) {
    const n = sheet.rowCount + 1;
    const size = to - from + 1;
    const complete = `AND(COUNT(D${from}:D${to})=${size},COUNT(E${from}:E${to})=${size})`;
    const row = sheet.addRow([name]);
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = {
      formula: `IF(${complete},ROUND(0.6*AVERAGE(D${from}:D${to})+0.4*AVERAGE(E${from}:E${to}),2),"")`,
      result: "",
    };
    row.getCell(2).numFmt = "0.00";
    row.getCell(3).value = {
      formula: `IF(B${n}="","Lengkapi skor dosen dan sejawat",IF(B${n}>=D${n},"Memenuhi target tahap","Perlu tindakan perbaikan"))`,
      result: "Lengkapi skor dosen dan sejawat",
    };
    row.getCell(4).value = {
      formula: `CHOOSE($D$2,${Object.values(STAGE_TARGETS).join(",")})`,
      result: STAGE_TARGETS[1],
    };
    row.getCell(4).numFmt = "0.0";
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

const BUILDERS: Record<ToolkitSlug, (db: Db) => Buffer | Promise<Buffer>> = {
  "rps-permata": buildRps,
  "lkm-permata": buildLkm,
  "rubrik-4c": buildRubric,
  "alasan-tpack": buildTpack,
  "catatan-ai": buildAiNotes,
  "naskah-video": buildVideoScript,
  "validasi-guru": buildValidation,
};

async function buildOne(db: Db, item: (typeof TOOLKIT)[number]): Promise<ToolkitFile> {
  return {
    fileName: `draf-${item.slug}.${item.extension}`,
    contentType: MIME[item.extension],
    data: await BUILDERS[item.slug](db),
  };
}

/** Membuat satu berkas atau paket lengkap. Null bila namanya tidak dikenal. */
export async function buildToolkitFile(db: Db, slug: string): Promise<ToolkitFile | null> {
  if (slug === PACKAGE_SLUG) {
    const files = await Promise.all(TOOLKIT.map((item) => buildOne(db, item)));
    const guide = [
      "PERANGKAT MODEL PERMATA",
      "Seluruh isi paket ini adalah draf yang perlu disesuaikan dengan mata kuliah Anda.",
      "",
      ...TOOLKIT.map((item, i) => `${files[i].fileName}\r\n  ${item.title}. ${item.use}`),
    ].join("\r\n");
    return {
      fileName: "perangkat-permata.zip",
      contentType: MIME.zip,
      data: createZip([
        { name: "BACA-DULU.txt", data: `\ufeff${guide}\r\n` },
        ...files.map((file) => ({ name: file.fileName, data: file.data })),
      ]),
    };
  }
  const item = TOOLKIT.find((entry) => entry.slug === slug);
  return item ? buildOne(db, item) : null;
}
