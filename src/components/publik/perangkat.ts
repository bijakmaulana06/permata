/** Daftar perangkat yang dapat diunduh. Dipakai halaman (daftar) dan server (pembuatan berkas). */
export const TOOLKIT = [
  {
    slug: "rps-permata",
    title: "Kerangka RPS 16 pertemuan",
    use: "Empat tahap, capaian, luaran, dan kegiatan setiap pertemuan.",
    format: "Word",
    extension: "docx",
  },
  {
    slug: "lkm-permata",
    title: "Lembar kerja mahasiswa",
    use: "Panduan kerja tim 150 menit, dari hasil kuis sampai revisi.",
    format: "Word",
    extension: "docx",
  },
  {
    slug: "rubrik-4c",
    title: "Rubrik 4C",
    use: "Dua puluh indikator dengan hitungan skor akhir otomatis.",
    format: "Excel",
    extension: "xlsx",
  },
  {
    slug: "alasan-tpack",
    title: "Lembar alasan TPACK",
    use: "Alasan isi, pedagogi, dan teknologi untuk setiap keputusan produk.",
    format: "Word",
    extension: "docx",
  },
  {
    slug: "catatan-ai",
    title: "Lembar catatan AI",
    use: "Alat yang dipakai, bagian yang dibantu, dan pemeriksaan tim.",
    format: "Word",
    extension: "docx",
  },
  {
    slug: "naskah-video",
    title: "Templat naskah video bersegmen",
    use: "Empat segmen, soal, umpan balik, dan versi tanpa internet.",
    format: "Word",
    extension: "docx",
  },
  {
    slug: "validasi-guru",
    title: "Lembar validasi guru mitra",
    use: "Tujuh aspek, saran, dan tanda bahaya materi.",
    format: "Word",
    extension: "docx",
  },
] as const;

export type ToolkitSlug = (typeof TOOLKIT)[number]["slug"];
export const PACKAGE_SLUG = "paket-lengkap";
export const toolkitHref = (slug: ToolkitSlug | typeof PACKAGE_SLUG) => `/perangkat/${slug}`;

/** Daftar periksa kesiapan kelas. `id` disimpan di browser, jadi jangan diubah. */
export const READINESS_ITEMS = [
  { id: "video", label: "Video 8 sampai 12 menit sudah dibagi menjadi segmen 2 sampai 3 menit" },
  { id: "soal", label: "Setiap segmen punya satu soal, ditambah satu soal penutup" },
  { id: "bacaan", label: "Bacaan unit sudah diperiksa dan dibagikan" },
  { id: "akses", label: "Bahan tanpa internet tersedia bagi mahasiswa yang membutuhkan" },
  { id: "tim", label: "Tim dan peran setiap anggota sudah ditetapkan" },
  { id: "rubrik", label: "Rubrik 4C sudah dijelaskan kepada mahasiswa" },
  { id: "guru", label: "Guru mitra sudah dihubungi dan jadwal validasinya disepakati" },
  { id: "pembuka", label: "Rencana 15 menit pembuka sudah disusun dari hasil kuis" },
] as const;
