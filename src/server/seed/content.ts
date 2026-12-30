/**
 * Draf akademik awal untuk rubrik dan naskah. Seluruhnya disalin ke database
 * saat seeding, lalu dapat diganti tim pengembang model lewat panel Admin.
 */
import aspects from "./data/aspects.json";
import levels from "./data/levels.json";
import meetings from "./data/meetings.json";
import perf from "./data/perf.json";
import stageIndicators from "./data/stageInd.json";
import units from "./data/units.json";
import extraUnits from "./data/units-extra.json";

export const SKILL_KEYS = ["CRITICAL_THINKING", "CREATIVITY", "COMMUNICATION", "COLLABORATION"] as const;
const LEVEL_LABELS = ["Perlu bimbingan", "Cukup", "Baik", "Sangat baik"];

const SKILL_INDICATORS: [name: string, indicators: [string, string][]][] = [
  [
    "Berpikir kritis",
    [
      ["Mengidentifikasi masalah", "Membedakan gejala dari penyebab dalam situasi pembelajaran."],
      ["Menggunakan bukti", "Mendukung pernyataan dengan data lapangan atau sumber yang dapat diperiksa."],
      ["Menimbang pilihan", "Membandingkan sedikitnya dua pilihan sebelum mengambil keputusan."],
      ["Menarik simpulan", "Menyimpulkan sesuai kekuatan data dan menyebut keterbatasannya."],
      ["Mengevaluasi hasil", "Memeriksa kembali keputusan dan memperbaikinya berdasarkan temuan."],
    ],
  ],
  [
    "Kreativitas",
    [
      ["Kelancaran gagasan", "Mengajukan beberapa gagasan yang relevan dengan kebutuhan siswa."],
      ["Keluwesan", "Melihat masalah dari sudut pandang siswa, guru, dan lingkungan sekolah."],
      ["Kebaruan", "Menghadirkan unsur yang berbeda dari bahan ajar yang sudah dipakai."],
      ["Pengembangan gagasan", "Mengolah gagasan menjadi kegiatan, visual, atau permainan yang utuh."],
      ["Kebermanfaatan", "Memastikan gagasan dapat dipakai dengan waktu dan sarana yang ada."],
    ],
  ],
  [
    "Komunikasi",
    [
      ["Kejelasan pesan", "Menyampaikan gagasan secara runtut dan mudah dipahami."],
      ["Kesesuaian dengan pendengar", "Menyesuaikan bahasa untuk siswa SD, guru, dan sejawat."],
      ["Menyimak dan menanggapi", "Memahami pertanyaan lalu menjawabnya dengan tepat dan santun."],
      ["Memberi umpan balik", "Menyampaikan pujian dan saran yang spesifik serta dapat ditindaklanjuti."],
      ["Pemanfaatan media", "Memakai tulisan, gambar, atau media digital yang mendukung pesan."],
    ],
  ],
  [
    "Kolaborasi",
    [
      ["Tanggung jawab", "Menyelesaikan bagian tugas sesuai kesepakatan dan tenggat."],
      ["Kontribusi", "Memberi sumbangan nyata pada produk dan diskusi tim."],
      ["Menghargai pendapat", "Mendengarkan dan mempertimbangkan pendapat yang berbeda."],
      ["Mencari kesepakatan", "Menyelesaikan perbedaan melalui alasan dan keputusan bersama."],
      ["Saling membantu", "Mendukung anggota yang kesulitan agar tim maju bersama."],
    ],
  ],
];

export const SKILLS = SKILL_INDICATORS.map(([name, indicators], i) => ({
  key: SKILL_KEYS[i],
  order: i + 1,
  name,
  indicators: indicators.map(([title, description], n) => ({ order: n + 1, name: title, description })),
  levels: levels[i].map((descriptor, n) => ({ score: n + 1, label: LEVEL_LABELS[n], descriptor })),
  stageFocus: perf.map((stage, n) => ({ stageNumber: n + 1, performance: stage[i][0], evidence: stage[i][1] })),
}));

export const STAGE_INDICATORS = stageIndicators.flatMap((stage, s) =>
  stage.map(([name, evidence, criterion, assessor], i) => ({
    stageNumber: s + 1,
    order: i + 1,
    name,
    evidence,
    criterion,
    assessor,
  })),
);

export const VALIDATION_ASPECTS = aspects.map(([name, description], i) => ({ order: i + 1, name, description }));

export const SYNTAX_PHASES = [
  {
    number: 1,
    name: "Menyimak segmen",
    moment: "BEFORE" as const,
    duration: "90 menit belajar mandiri",
    lecturerRole: "Menyiapkan video yang dibagi menjadi segmen pendek dan menyampaikan capaian pembelajaran.",
    studentRole: "Menonton satu segmen setiap kali, dengan kendali untuk berhenti dan mengulang.",
    technology: "Video pembelajaran, ruang belajar Permata, pengingat terjadwal.",
    skills: ["Berpikir kritis"],
  },
  {
    number: 2,
    name: "Menjawab dan bertanya",
    moment: "BEFORE" as const,
    duration: "30 menit belajar mandiri",
    lecturerRole: "Membaca jawaban mahasiswa untuk menemukan bagian yang masih sulit.",
    studentRole: "Menjawab pertanyaan tiap segmen dan menulis satu hal yang belum dipahami.",
    technology: "Kuis daring, bilah kemajuan, umpan balik otomatis.",
    skills: ["Berpikir kritis", "Komunikasi"],
  },
  {
    number: 3,
    name: "Mengurai kesulitan",
    moment: "DURING" as const,
    duration: "40 menit di kelas",
    lecturerRole:
      "Membahas kesulitan yang paling sering muncul dan mengaitkannya dengan situasi nyata di sekolah.",
    studentRole: "Menjelaskan pemahamannya kepada teman dan memperbaiki kekeliruan.",
    technology: "Papan jawaban bersama atau jajak pendapat langsung.",
    skills: ["Berpikir kritis", "Komunikasi"],
  },
  {
    number: 4,
    name: "Memecahkan masalah",
    moment: "DURING" as const,
    duration: "80 menit di kelas",
    lecturerRole: "Memberi kasus pembelajaran, mengatur kelompok, dan mendampingi tanpa memberi jawaban.",
    studentRole: "Menganalisis kasus, lalu merancang kegiatan belajar, media, atau asesmen.",
    technology: "Dokumen kolaboratif, aplikasi pembuat media, atau simulasi.",
    skills: ["Berpikir kritis", "Kreativitas", "Kolaborasi"],
  },
  {
    number: 5,
    name: "Menyajikan karya",
    moment: "DURING" as const,
    duration: "30 menit di kelas",
    lecturerRole: "Memandu praktik mengajar singkat dan memberi umpan balik memakai rubrik 4C.",
    studentRole: "Mempraktikkan rancangan di depan teman dan menanggapi praktik kelompok lain.",
    technology: "Media buatan mahasiswa, salindia, atau rekaman praktik mengajar.",
    skills: ["Kreativitas", "Kolaborasi", "Komunikasi"],
  },
  {
    number: 6,
    name: "Merefleksikan",
    moment: "AFTER" as const,
    duration: "± 3,9 jam belajar mandiri",
    lecturerRole: "Memberi pengakuan atas kemajuan mahasiswa dan menyiapkan tindak lanjut.",
    studentRole: "Menilai praktiknya sendiri, memperbaiki rancangan, dan menetapkan target berikutnya.",
    technology: "Portofolio digital, lencana, ringkasan kemajuan.",
    skills: ["Berpikir kritis", "Komunikasi"],
  },
];

export const STAGES = [
  {
    number: 1 as const,
    name: "Analisis kebutuhan",
    deliverable: "Laporan analisis kebutuhan",
    requirement:
      "Laporan disetujui dosen, kebutuhan dikonfirmasi guru, dan ketercapaian sekurang-kurangnya 70% tanpa skor 1.",
    evaluationWindow: "Pertemuan 5",
    lastMeeting: 5,
  },
  {
    number: 2 as const,
    name: "Desain",
    deliverable: "Rancangan bahan ajar",
    requirement:
      "Rancangan dinyatakan layak oleh dosen dan guru, dan ketercapaian sekurang-kurangnya 70% tanpa skor 1.",
    evaluationWindow: "Pertemuan 8",
    lastMeeting: 8,
  },
  {
    number: 3 as const,
    name: "Pengembangan",
    deliverable: "Bahan ajar yang sudah direvisi",
    requirement:
      "Guru menyatakan produk layak, revisi wajib selesai, dan ketercapaian sekurang-kurangnya 70% tanpa skor 1.",
    evaluationWindow: "Pertemuan 12",
    lastMeeting: 12,
  },
  {
    number: 4 as const,
    name: "Implementasi",
    deliverable: "Laporan penerapan dan versi akhir",
    requirement: "Perbaikan selesai sebelum nilai akhir ditetapkan.",
    evaluationWindow: "Pertemuan 14 sampai 16",
    lastMeeting: 16,
  },
];

const SHORT_TITLES = [
  "Orientasi dan konsep inovatif",
  "Siswa SD, kurikulum, dan ragam bahan ajar",
  "Instrumen analisis kebutuhan",
  "Observasi di sekolah",
  "Analisis data dan kebutuhan",
  "Tujuan, gagasan, dan spesifikasi",
  "Storyboard dan validasi",
  "UTS: seminar rancangan",
  "Draf 1: isi dan bahasa",
  "Draf 2: tampilan dan media",
  "Validasi oleh guru",
  "Revisi dan uji keterbacaan",
  "Simulasi mengajar",
  "Penerapan di SD",
  "Analisis hasil dan revisi",
  "UAS: pameran karya",
];

/** Unit yang wajib tuntas sebelum pertemuan, lalu unit ulasan yang tidak dihitung. */
const MEETING_UNITS: { required: number[]; review: number[] }[] = [
  { required: [1], review: [] },
  { required: [2], review: [] },
  { required: [3], review: [] },
  { required: [4], review: [] },
  { required: [5], review: [] },
  { required: [6], review: [] },
  { required: [7], review: [] },
  { required: [], review: [1, 2, 3, 4, 5, 6, 7] },
  { required: [8], review: [] },
  { required: [9], review: [] },
  { required: [10], review: [] },
  { required: [], review: [7, 8] },
  { required: [11], review: [] },
  { required: [], review: [4, 10, 11] },
  { required: [12], review: [] },
  { required: [], review: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
];

type Agenda = [title: string, description: string, minutes: number][];

const CLASS_AGENDA = (activity: string): Agenda => [
  ["Membahas kuis dan forum", "Mulai dari soal yang paling sering keliru.", 15],
  ["Penguatan konsep", "Contoh dan kontra-contoh dari materi unit.", 25],
  ["Kerja tim", `${activity}.`, 80],
  ["Presentasi dan umpan balik", "Dua tim menyajikan hasil sementara, tim lain menanggapi.", 20],
  ["Penutup", "Kesepakatan tugas, tenggat, dan persiapan pertemuan berikutnya.", 10],
];

const SPECIAL_AGENDA: Record<number, Agenda> = {
  4: [
    ["Koordinasi di sekolah", "Bertemu guru kelas dan meninjau pembagian tugas.", 15],
    ["Pengamatan pembelajaran", "Mengamati satu pembelajaran memakai instrumen yang disetujui.", 70],
    ["Wawancara dan angket", "Mewawancarai guru kelas dan membagikan angket kepada siswa.", 50],
    ["Penutup", "Memeriksa kelengkapan data dan berpamitan kepada sekolah.", 15],
  ],
  8: [
    ["Seminar rancangan", "Setiap tim menyajikan 10 menit dan menjawab pertanyaan 10 menit.", 140],
    ["Penutup", "Menyepakati tenggat tabel revisi.", 10],
  ],
  14: [
    ["Persiapan kelas", "Menata alat, bahan ajar, dan rencana cadangan.", 20],
    ["Pelaksanaan pembelajaran", "Menerapkan bahan ajar sekurang-kurangnya 2 jam pelajaran.", 80],
    ["Pengumpulan data", "Mengisi angket, tes singkat, dan catatan pengamatan.", 30],
    ["Diskusi dengan guru", "Membahas hasil pengamatan guru kelas.", 20],
  ],
  16: [
    ["Pameran karya", "Dosen, guru, dan sejawat mengunjungi karya setiap tim.", 50],
    ["Presentasi dan tanya jawab individual", "Setiap anggota menjelaskan proses dan alasannya.", 85],
    ["Penutup", "Penyerahan karya dan refleksi semester.", 15],
  ],
};

const MOMENTS = ["BEFORE", "DURING", "AFTER"] as const;

export const MEETINGS = meetings.map((meeting, i) => ({
  number: meeting.n,
  stageNumber: STAGES.find((stage) => meeting.n <= stage.lastMeeting)!.number,
  title: meeting.judul,
  shortTitle: SHORT_TITLES[i],
  objective: `Mahasiswa mampu ${meeting.tujuan}`,
  output: meeting.luar,
  materialNote: meeting.materi,
  note: meeting.cat || null,
  activities: meeting.fase.map(([label, description, tools, skills], n) => ({
    moment: MOMENTS[n],
    label,
    description,
    tools,
    skills,
  })),
  agenda: SPECIAL_AGENDA[meeting.n] ?? CLASS_AGENDA(meeting.fase[1][1]),
  units: MEETING_UNITS[i],
}));

interface RawUnit {
  no: number;
  t: string;
  p: string;
  a: string;
  S: { n: string; m: number; cap: string[]; q: string; o: (string | number)[][] }[];
}

const READINGS: Record<number, { title: string; body: string; question: string; references: string }> = {
  1: {
    title: "Sumber belajar, media, dan bahan ajar",
    body: "Bahan ajar disebut inovatif bila:\n\n- menjawab kebutuhan nyata;\n- membawa unsur baru bagi kelas yang memakainya;\n- membuat pengalaman belajar lebih baik.\n\n| Istilah | Pengertian | Contoh |\n| --- | --- | --- |\n| Sumber belajar | Apa saja yang dapat dipelajari siswa | Pasar, kebun sekolah, narasumber |\n| Media pembelajaran | Alat atau saluran penyampai pesan | Gambar, video, kartu bilangan |\n| Bahan ajar | Materi runtut dengan tujuan, isi, kegiatan, dan asesmen | Modul, LKPD, buku cerita berkegiatan |",
    question: "Kapan bahan ajar digital justru kurang tepat bagi siswa di sekolah mitra?",
    references: "Dewantara (1977); Prastowo.",
  },
  2: {
    title: "Ciri siswa kelas rendah dan kelas tinggi",
    body: "Arti bagi bahan ajar:\n\n- Mulai dari benda nyata, lalu gambar, lalu simbol.\n- Kelas rendah memakai teks pendek yang dibacakan.\n- Sediakan kerja berpasangan dan hindari peringkat terbuka.\n- Beri ruang tulis lebar dan kegiatan bergerak untuk kelas rendah.\n\n| Aspek | Kelas I sampai III | Kelas IV sampai VI |\n| --- | --- | --- |\n| Kognitif | Berpikir melalui benda dan pengalaman langsung | Mengelompokkan, mengurutkan, dan menalar hal konkret |\n| Bahasa | Belajar membaca | Membaca untuk belajar |\n| Sosial-emosional | Bergantung pada persetujuan guru | Kelompok sebaya makin penting |\n| Fisik-motorik | Cepat lelah bila duduk lama | Tahan bekerja lebih lama |",
    question: "Bukti apa di kelas yang menunjukkan bahwa seorang siswa belum siap beralih dari gambar ke simbol?",
    references: "Piaget dan Inhelder (1969); Erikson (1963); Santrock.",
  },
  3: {
    title: "Lima teori belajar dan wujudnya",
    body: "Bantuan dikurangi bertahap:\n\n1. Contoh soal yang dikerjakan lengkap.\n2. Soal serupa dengan sebagian langkah dikosongkan.\n3. Soal dengan petunjuk kata kunci.\n4. Soal mandiri tanpa petunjuk.\n\n| Teori | Belajar dipahami sebagai | Wujud dalam bahan ajar |\n| --- | --- | --- |\n| Behaviorisme | Perubahan perilaku melalui latihan dan penguatan | Latihan bertahap dengan umpan balik segera |\n| Kognitivisme | Pengolahan dan penataan informasi dalam ingatan | Peta konsep, urutan konkret ke abstrak |\n| Konstruktivisme | Membangun pemahaman lewat pengalaman | Percobaan dan manipulasi benda |\n| Sosiokultural | Tumbuh melalui interaksi dan bantuan | Kerja berpasangan, petunjuk bertahap |\n| Sosial kognitif | Mengamati model dan membangun keyakinan diri | Contoh langkah demi langkah |",
    question: "Dalam pembelajaran yang Anda amati, teori mana yang paling tampak, dan apa buktinya?",
    references: "Vygotsky (1978); Bruner (1966); Wood, Bruner, dan Ross (1976); Schunk (2012).",
  },
  4: {
    title: "Menyesuaikan konten, proses, dan produk",
    body: "Yang dapat disesuaikan:\n\n- **Konten:** versi teks pendek dan lengkap.\n- **Proses:** kartu petunjuk bagi yang membutuhkan.\n- **Produk:** gambar, tulisan, atau penjelasan lisan.\n\n| Prinsip UDL | Pertanyaan perancang | Contoh di SD |\n| --- | --- | --- |\n| Keterlibatan | Mengapa siswa mau belajar dan bertahan? | Pilihan tema, tantangan bertingkat |\n| Penyajian | Apakah isi dapat diakses lebih dari satu cara? | Teks disertai gambar dan audio |\n| Aksi dan ekspresi | Bagaimana siswa menunjukkan pemahamannya? | Menjawab lisan, menempel, atau menulis |",
    question: "Bagaimana membuat versi bantuan tanpa membuat siswa yang memakainya merasa dibedakan?",
    references: "Tomlinson (2014); CAST; Pashler dkk. (2008).",
  },
  5: {
    title: "Membaca kesulitan siswa",
    body: "Cara membaca kesulitan siswa:\n\n1. Catat gejala yang terlihat.\n2. Tulis dugaan penyebabnya.\n3. Cari data yang memastikan dugaan itu.\n4. Tentukan arah bahan ajar.\n\n| Gejala | Kemungkinan penyebab | Data yang memastikan |\n| --- | --- | --- |\n| Salah menjumlah pecahan | Konsep bagian yang sama besar belum dikuasai | Minta siswa menggambar setengah dan seperempat |\n| Mengira seperempat lebih besar dari setengah | Miskonsepsi dari bilangan bulat | Wawancara singkat tentang alasan jawaban |\n| Tidak dapat menjawab soal cerita | Hambatan membaca, bukan hitungan | Bacakan soalnya, lalu lihat hasilnya |\n| Cepat berhenti bekerja | Tugas terlalu sulit atau tidak bermakna | Amati kapan siswa berhenti |",
    question: "Temuan mana yang baru berupa gejala dan belum menjelaskan penyebab?",
    references: "Ausubel (1968); Black dan Wiliam (1998).",
  },
  6: {
    title: "Dari tujuan ke kegiatan",
    body: "Urutan desain mundur:\n\n1. Tetapkan kemampuan yang ingin dicapai siswa.\n2. Tentukan bukti yang menunjukkan kemampuan itu.\n3. Pilih kegiatan yang menghasilkan bukti tersebut.\n\n| Tujuan | Bukti | Kegiatan |\n| --- | --- | --- |\n| Membandingkan dua pecahan sederhana | Gambar dua pecahan beserta alasannya | Melipat dua kertas berukuran sama lalu membandingkan bagiannya |\n| Menulis petunjuk sederhana | Petunjuk tiga langkah yang dapat diikuti teman | Menulis, mencoba petunjuk teman, lalu memperbaiki |",
    question: "Bagian blueprint mana yang belum memiliki bukti ketercapaian?",
    references: "Wiggins dan McTighe (2005); Biggs dan Tang (2011).",
  },
  7: {
    title: "Halaman yang meringankan beban siswa",
    body: "Periksa setiap halaman:\n\n- Satu gagasan utama untuk satu halaman.\n- Keterangan berada di dekat gambarnya.\n- Gambar menjelaskan isi, bukan menghias.\n- Tulisan kontras dengan latar dan cukup besar.\n\n| Masalah | Akibat bagi siswa | Perbaikan |\n| --- | --- | --- |\n| Banyak istilah sekaligus | Kewalahan | Bagi ke beberapa halaman |\n| Teks jauh dari gambar | Perhatian terbagi | Dekatkan label |\n| Arti hanya lewat warna | Sebagian siswa tidak menangkapnya | Tambahkan ikon atau tulisan |",
    question: "Unsur apa di storyboard tim yang paling banyak memakai perhatian siswa tanpa membantu belajarnya?",
    references: "Sweller (1988); Mayer (2009).",
  },
  8: {
    title: "Menulis untuk siswa SD",
    body: "Prinsip menulis untuk siswa SD:\n\n- Pakai kalimat pendek dengan satu gagasan.\n- Pilih kata konkret dan jelaskan istilah baru saat pertama kali muncul.\n- Tulis satu perintah untuk satu tindakan.\n- Sapa siswa secara langsung dan hangat.\n- Pakai contoh dari lingkungan siswa.\n\n| Sebelum | Sesudah |\n| --- | --- |\n| Lakukanlah pengamatan terhadap tumbuhan yang terdapat di sekitar lingkungan sekolah kemudian identifikasikan bagian-bagiannya. | Pergilah ke halaman sekolah. Pilih satu tumbuhan. Gambarlah akar, batang, dan daunnya. |\n| Proses penguapan terjadi dikarenakan adanya peningkatan suhu. | Air yang terkena panas matahari berubah menjadi uap. Perubahan ini disebut penguapan. |",
    question: "Apakah kalimat yang lebih pendek selalu lebih mudah dipahami?",
    references: "Pedoman penulisan buku nonteks dan bacaan berjenjang untuk siswa SD.",
  },
  9: {
    title: "Menjaga minat tanpa bergantung pada hadiah",
    body: "Dukung tiga kebutuhan dasar siswa:\n\n- **Kompetensi:** mulai dari keberhasilan kecil.\n- **Otonomi:** beri pilihan yang bermakna.\n- **Keterhubungan:** sediakan kerja berpasangan.\n\n| Unsur permainan | Bermanfaat bila | Kurang tepat bila |\n| --- | --- | --- |\n| Poin | Menunjukkan kemajuan terhadap tujuan | Menjadi satu-satunya alasan bekerja |\n| Tantangan | Tingkatnya dapat dipilih | Sama untuk semua siswa |\n| Kompetisi | Antarkelompok dan singkat | Mempermalukan siswa yang tertinggal |",
    question: "Kegiatan mana yang tetap menarik bila semua hadiahnya dihapus?",
    references: "Deci dan Ryan (2000); Vygotsky (1978).",
  },
  10: {
    title: "Asesmen yang mengubah langkah berikutnya",
    body: "Umpan balik yang dapat dipakai menjawab tiga pertanyaan:\n\n1. Apa tujuannya?\n2. Di mana posisi siswa sekarang?\n3. Apa langkah berikutnya?\n\n| Masukan validator | Prioritas | Alasan |\n| --- | --- | --- |\n| Ada kesalahan konsep atau bahaya bagi siswa | Segera | Berdampak pada pemahaman atau keselamatan |\n| Petunjuk sulit diikuti | Tinggi | Menghambat kegiatan |\n| Saran tampilan | Menyusul | Dikerjakan setelah isi benar |",
    question: "Masukan mana yang Anda tolak, dan bagaimana Anda menjelaskan alasannya kepada guru?",
    references: "Black dan Wiliam (1998); Hattie dan Timperley (2007).",
  },
  11: {
    title: "Rencana pelaksanaan dan TPACK",
    body: "Rencana pelaksanaan memuat tujuan, langkah, pembagian peran, waktu, dan rencana cadangan.\n\n| Unsur TPACK | Pertanyaan tim |\n| --- | --- |\n| Isi | Bagian mana yang paling sulit bagi siswa? |\n| Pedagogi | Kegiatan apa yang membantu siswa memahaminya? |\n| Teknologi | Apa yang dapat dilakukan siswa dengan alat ini yang sulit dilakukan tanpanya? |\n\nTeknologi yang tepat dapat berupa kertas lipat, gambar besar, atau video singkat. Ukurannya adalah manfaat bagi belajar siswa.",
    question: "Kapan alat sederhana lebih tepat daripada alat digital?",
    references: "Mishra dan Koehler (2006); Shulman (1986).",
  },
  12: {
    title: "Menafsirkan hasil penerapan",
    body: "Jawab tiga pertanyaan secara berurutan:\n\n1. Apa yang berhasil?\n2. Untuk siapa?\n3. Mengapa?\n\n| Data | Yang dapat disimpulkan | Yang belum dapat disimpulkan |\n| --- | --- | --- |\n| Tes sebelum dan sesudah di satu kelas | Perubahan kemampuan siswa di kelas itu | Keefektifan untuk semua sekolah |\n| Angket guru | Kepraktisan menurut guru tersebut | Pendapat guru lain |\n| Catatan pengamatan | Bagian yang memerlukan bantuan | Penyebab pasti tanpa data tambahan |",
    question: "Temuan mana yang paling mengubah cara tim memandang produknya?",
    references: "Schön (1983); Branch (2009).",
  },
};

export const UNITS = [...(units as RawUnit[]), ...(extraUnits as RawUnit[])]
  .sort((a, b) => a.no - b.no)
  .map((unit) => {
    const toQuestion = (item: RawUnit["S"][number]) => ({
      prompt: item.q,
      options: item.o.map(([label, isCorrect, feedback], i) => ({
        order: i + 1,
        label: String(label),
        isCorrect: isCorrect === 1,
        feedback: String(feedback),
      })),
    });
    const body = unit.S.filter((item) => item.m > 0);
    const closing = unit.S.find((item) => item.m === 0)!;
    let cursor = 0;
    const segments = body.map((item, i) => {
      const startSec = cursor;
      cursor += item.m * 60;
      return {
        order: i + 1,
        title: item.n,
        startSec,
        endSec: cursor,
        transcript: item.cap,
        question: toQuestion(item),
      };
    });
    return {
      number: unit.no,
      title: unit.t,
      description: unit.p.replace(/^Unit \d+, d/, "D"),
      fieldTask: unit.a,
      durationSec: cursor,
      segments,
      closing: toQuestion(closing),
      reading: READINGS[unit.no],
    };
  });

export const UAS_ITEMS = [
  "Laporan analisis kebutuhan",
  "Rancangan tervalidasi",
  "Produk akhir",
  "Lembar validasi dan tabel revisi",
  "Laporan penerapan",
];
