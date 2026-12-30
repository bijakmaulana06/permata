# Arah desain Permata

Subjek: bangunan kristal berisi perpustakaan, tempat calon guru SD belajar. Kristal bening di siang hari, hangat dari dalam. Acuan bentuk: `../Website Model Permata-project/assets/53c4ddb9cd841eb13cc7faa6507b440d.webp`. Acuan isi dan susunan: `../Website Model Permata-project/*Putih3D.dc.html` (READ-ONLY).

## Berlaku di mana saja
- Token warna di `src/app/globals.css`: paper, surface, ink, ink-soft, line, control, emerald (tindakan utama, selesai), sapphire (sedang berjalan, fokus), amber (perlu perhatian). Jangan menambah warna aksen lain.
- Huruf: Plus Jakarta Sans saja. Judul tebal dan rapat (`font-bold tracking-tight text-balance`), huruf kalimat. Teks isi 16 px ke atas, lebar baca paling banyak 68ch.
- Angka penting memakai `tabular-nums`, format Indonesia (`2,5`, `75%`), waktu WIB.
- Satu tombol utama per layar. Label tombol memakai kata kerja spesifik: "Kirim Validasi", "Bagi Segmen".
- Target sentuh sedikitnya 44 px. Kontras teks sedikitnya 4,5:1. Status selalu punya teks, tidak hanya warna.
- Dilarang: gradien ungu atau neon, cahaya pendar pada UI, tiga kartu ikon sejajar, label mono `01 / 02`, eyebrow huruf besar di atas judul, lencana "Baru", bayangan lebar pada setiap kotak, kartu di dalam kartu, em dash di teks UI.
- Bahasa Indonesia utuh, jernih, profesional. Sapaan "Anda". Tidak ada kalimat promosi kosong. Data contoh diberi tanda contoh; jangan mengarang testimoni atau angka hasil penelitian.

## Website publik
Rujukan rasa: lettra.dev. Satu dunia 3D penuh layar yang terus berjalan di belakang delapan bagian, navigasi pil kecil melayang, judul besar di atas adegan, sedikit teks per layar. Lenis dan GSAP hanya di sini. DPR paling tinggi 1,5. `prefers-reduced-motion`: kamera berpindah tanpa animasi panjang, isi tetap lengkap.

## Ruang kerja (LMS)
Tipografi dan grid bersih, garis tipis alih-alih kartu bertumpuk, native scroll. Layar dibuka langsung dengan tugas atau keputusan berikutnya. Tabel padat untuk Dosen, satu kolom fokus untuk Mahasiswa. Tidak ada 3D di Dosen, Guru Mitra, dan Admin. Gerak dari CSS saja: isi muncul (`ruang`, `muncul`), bilah tumbuh ke nilainya (`tumbuh`), penanda berdenyut saat status berganti (`tanda`). Isi muncul paling lama 500 ms termasuk jeda, dan tidak pernah menahan klik.

Permata di ruang Mahasiswa boleh bergerak lebih kaya: sisi mendarat saat halaman dibuka, satu kilau mengelilingi sisi yang menyala, dan percikan saat ada sisi baru. Setelah itu kanvas kembali diam (`frameloop="demand"`). Di Mode Hemat Kuota, perayaan memakai SVG.

## Makna permata
Arti ini dipakai di website publik (bagian Makna) dan ruang Mahasiswa. Jangan memberi arti lain pada bagian yang sama.
- Enam belas sisi: enam belas pertemuan. Sisi bawah (1 sampai 8) memahami dan merancang; sisi atap (9 sampai 16) membuat dan menerapkan.
- Cahaya dari dalam: persiapan sebelum kelas. Kaca membuatnya terlihat oleh dosen.
- Rangka: tim yang saling mengunci.
- Mahkota terbuka: karya yang keluar menuju siswa SD.
- Tiga lapis yang terurai: tiga landasan model.
