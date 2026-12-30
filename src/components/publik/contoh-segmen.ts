/** Materi contoh untuk pengunjung. Sengaja berbeda dari soal di ruang belajar, karena kuncinya ikut ke browser. */
export interface SampleSegment {
  title: string;
  captions: readonly [string, string, string];
  question: string;
  options: readonly { label: string; correct: boolean; feedback: string }[];
}

export const SAMPLE_TOPIC = "Mengenalkan seperempat di kelas III";
/** Lama setiap kalimat di papan contoh. */
export const CAPTION_SECONDS = 4;

export const SAMPLE_SEGMENTS: readonly SampleSegment[] = [
  {
    title: "Arti seperempat",
    captions: [
      "Seperempat adalah satu dari empat bagian yang sama besar.",
      "Bila bagiannya tidak sama besar, namanya bukan seperempat.",
      "Karena itu, siswa perlu membandingkan ukuran sebelum menghitung bagian.",
    ],
    question: "Roti dipotong menjadi empat, tetapi satu potong jauh lebih besar. Apa yang Anda katakan kepada siswa?",
    options: [
      { label: "Setiap potong adalah seperempat, karena ada empat potong", correct: false, feedback: "Periksa kembali ukuran potongannya. Jumlah bagian saja belum cukup." },
      { label: "Potongannya belum seperempat, karena ukurannya berbeda", correct: true, feedback: "Tepat. Bagian harus sama besar sebelum diberi nama pecahan." },
      { label: "Potongan yang besar adalah seperempat", correct: false, feedback: "Bandingkan keempat potongan itu. Apa syarat agar sebuah bagian disebut seperempat?" },
    ],
  },
  {
    title: "Dari benda ke lambang",
    captions: [
      "Mulai dari benda yang dapat dipegang, misalnya kertas lipat.",
      "Lanjutkan dengan gambar lipatan itu di buku siswa.",
      "Tulis lambang 1/4 paling akhir, setelah artinya dipahami.",
    ],
    question: "Siswa sudah melipat kertas menjadi empat. Apa langkah berikutnya?",
    options: [
      { label: "Menghafal pengertian pecahan", correct: false, feedback: "Siswa baru saja memegang benda. Langkah mana yang masih dekat dengan pengalaman itu?" },
      { label: "Menggambar lipatannya dan mewarnai satu bagian", correct: true, feedback: "Tepat. Gambar menjembatani benda dan lambang." },
      { label: "Mengerjakan sepuluh soal penjumlahan pecahan", correct: false, feedback: "Lambang datang paling akhir. Ada satu tahap yang terlewat." },
    ],
  },
  {
    title: "Membaca kekeliruan",
    captions: [
      "Sebagian siswa mengira 1/4 lebih besar daripada 1/2.",
      "Alasannya masuk akal bagi mereka: empat lebih besar daripada dua.",
      "Beri kesempatan membandingkan, lalu minta mereka menjelaskan yang terlihat.",
    ],
    question: "Seorang siswa menulis 1/4 lebih besar daripada 1/2. Apa tanggapan pertama Anda?",
    options: [
      { label: "Mengajaknya membandingkan lipatan pada dua kertas yang sama besar", correct: true, feedback: "Tepat. Siswa menemukan sendiri letak kekeliruannya." },
      { label: "Menyebutkan jawaban yang benar, lalu melanjutkan pelajaran", correct: false, feedback: "Jawabannya benar, tetapi alasan di balik kekeliruan siswa belum tersentuh." },
      { label: "Memberinya soal lain yang lebih mudah", correct: false, feedback: "Soal lain belum menunjukkan mengapa ia keliru. Apa yang dapat ia lihat langsung?" },
    ],
  },
  {
    title: "Memeriksa pemahaman",
    captions: [
      "Satu tugas pendek cukup untuk mengetahui siapa yang sudah paham.",
      "Minta siswa menunjukkan pemahamannya, bukan hanya menyebutkannya.",
      "Hasilnya menentukan apa yang Anda bahas pada awal pelajaran berikutnya.",
    ],
    question: "Tugas mana yang paling jelas menunjukkan pemahaman siswa?",
    options: [
      { label: "Menyalin lambang 1/4 lima kali", correct: false, feedback: "Menyalin melatih tulisan. Cari tugas yang menuntut siswa memakai artinya." },
      { label: "Menjawab “sudah paham” atau “belum”", correct: false, feedback: "Pengakuan siswa belum menjadi bukti. Apa yang dapat ia tunjukkan?" },
      { label: "Mewarnai seperempat pada dua bentuk yang berbeda", correct: true, feedback: "Tepat. Siswa memakai arti seperempat pada bentuk yang baru." },
    ],
  },
];

export const LOW_ACCESS_GUIDE = [
  { title: "Buka materi lebih awal", text: "Beri jeda beberapa hari sebelum kelas, agar mahasiswa sempat mencari jaringan." },
  { title: "Bagikan video berukuran kecil", text: "Sediakan berkas yang dapat disalin di kampus lewat komputer laboratorium atau kartu memori." },
  { title: "Sediakan versi bacaan", text: "Ganti video dengan transkrip yang dibagi menjadi segmen yang sama, lengkap dengan soalnya." },
  { title: "Terima jawaban dengan cara lain", text: "Pesan singkat atau kertas sudah cukup. Catat hasilnya sebelum menyusun 15 menit pembuka." },
  { title: "Pakai Mode Hemat Kuota", text: "Di ruang belajar, mahasiswa dapat mengganti tampilan 3D dengan gambar ringan dan membaca transkrip." },
] as const;
