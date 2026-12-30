# Permata

Website publik dan semi-LMS untuk calon guru SD. Next.js (App Router), PostgreSQL, Prisma, Auth.js, Cloudflare R2.

| Alamat | Untuk |
| --- | --- |
| `/` | Website publik |
| `/mahasiswa` | Ruang mahasiswa |
| `/dosen` | Ruang dosen |
| `/admin` | Dosen Koordinator: moderasi cerita, rubrik, peran pengguna |
| `/developer` | Developer: kunci API, Resend, SMTP, Google, R2, Turnstile |
| `/developer/database` | Supabase dan cadangan D1, hanya di Vercel |
| `/siapkan` | Penyiapan pertama, hanya bila `SETUP_CODE` diatur dan belum ada Developer |
| `/validasi/[token]` | Lembar validasi Guru Mitra, tanpa akun |
| `/demo` | Mode Demo dengan data simulasi terpisah |

## Menjalankan di komputer sendiri, tanpa Docker

1. `npm install`
2. Salin `.env.example` menjadi `.env`, lalu isi `AUTH_SECRET`.
3. `npm run db:local` di terminal terpisah (PostgreSQL 16 lokal, data di `.local-db/`)
4. `npm run db:setup` (migrasi dan seed)
5. `npm run akun` untuk membuat akun Developer atau Dosen Koordinator
6. `npm run dev`

Pengingat terjadwal hanya berjalan bila `cron-worker` di Docker menyala. Di komputer sendiri, pengingat manual dari Dosen tetap terkirim.

## Akun Developer dan layanan luar

- Buat akun dengan `npm run akun`, di server dengan `docker compose exec app node setup/create-account.mjs`. Perintah yang sama mengganti kata sandi yang lupa. Satu email hanya untuk satu peran, dan Developer hanya dapat masuk dengan kata sandi.
- Isian di `/developer` mengalahkan `.env` dan berlaku paling lambat 15 detik kemudian. Setiap perubahan meminta kata sandi dan tercatat di riwayat, tanpa nilainya.
- Kunci disimpan terenkripsi (AES-256-GCM) dengan kunci turunan `AUTH_SECRET`. Bila `AUTH_SECRET` diganti, semua kunci harus diisi ulang. Simpan salinan `.env` terpisah dari cadangan database.
- Developer tidak dapat membuka kelas, nilai, atau daftar pengguna.

### Resend

1. Tambahkan domain di https://resend.com/domains, sebaiknya subdomain seperti `mail.contoh.ac.id`, lalu pasang catatan DNS yang ditampilkan sampai statusnya Verified.
2. Buat kunci API dengan izin **Sending access** untuk domain itu saja.
3. Isi pengirim dan kunci di `/developer`, simpan, lalu tekan **Kirim email uji**.

Paket gratis Resend dibatasi 100 email per hari. Pengingat yang melewati batas ditunda sampai kuota terbuka lagi pukul 07.00 WIB, atau dilewati bila kelas sudah dimulai. Setiap pengingat membawa kunci idempoten, sehingga percobaan ulang tidak menggandakan email.

## Vercel dengan Supabase dan D1

Versi ini berjalan berdampingan dengan versi Docker dari kode yang sama, dan dirancang untuk paket gratis. Web berada di Vercel, Supabase adalah database utama, dan D1 adalah cadangan yang dapat dibaca dan ditulis. Web mencapai D1 lewat Worker kecil di `cadangan/worker.ts`. Belum pernah dipasang di akun mana pun.

### Mencoba di komputer sendiri

1. `npm run lokal`, lalu buka http://localhost:8787. Setelah kode berubah, jalankan `npm run lokal -- --build`.
2. Buka `/siapkan` dengan `SETUP_CODE` dari `.dev.vars`, lalu buat akun Developer.
3. Buka **Database** di `/developer`, lalu tempel alamat Transaction pooler dari tombol Connect di Supabase.

Data lokal ada di `.wrangler/lokal`, rahasianya di `.dev.vars`. Keduanya tidak boleh dibagikan.

### Memasang

1. `npx wrangler login`, lalu `npm run cadangan`. Perintah ini membuat D1 dan Worker di akun Cloudflare, lalu menulis `.vercel.env`.
2. Kirim kode ke GitHub, termasuk `database_id` baru di `wrangler.jsonc`.
3. Impor repo di https://vercel.com/new. Isi Environment Variables dengan isi `.vercel.env`, hanya untuk Production, lalu Deploy.
4. Buka `/siapkan` di alamat baru, buat akun Developer, lalu sambungkan Supabase di **Database**. Pilih wilayah Singapura, sama dengan `vercel.json`.

Untuk domain sendiri, isi `APP_URL` dan `AUTH_URL` di Vercel dengan alamat HTTPS-nya. Simpan `.vercel.env` di tempat aman: tanpa `AUTH_SECRET` yang sama, alamat Supabase dan semua kunci harus diisi ulang.

### Saat Supabase mati

- Web pindah ke D1 pada permintaan pertama yang gagal. Pembaca dan penulis tetap dilayani, dengan jawaban lebih lambat.
- Supabase diperiksa setiap menit. Setelah dua pemeriksaan berhasil, data baru di D1 digabungkan dan web kembali ke Supabase.
- Bila baris yang sama berubah di kedua tempat, isi dari D1 yang dipakai. Isi dari Supabase disimpan di tabel `_Conflict` dan tercatat di halaman Database.
- Perubahan dalam beberapa detik terakhir sebelum Supabase mati mungkin belum tersalin ke D1. Perubahan itu tetap ada di Supabase dan muncul lagi setelah web kembali.

### Batas yang perlu diketahui

- Vercel Hobby hanya untuk pemakaian nonkomersial, dengan 4 jam CPU per bulan.
- Selama Supabase sehat, pengingat diperiksa setiap lima menit agar hemat kuota.
- Alamat Supabase tersimpan di D1. Bila Worker cadangan mati, proses yang sudah berjalan tetap memakai Supabase, tetapi proses baru tidak dapat dimulai.
- Setelah skema Prisma berubah, jalankan `npm run db:setup` lalu `npm run d1:skema`.

## Memasang di VPS Ubuntu

Image sudah diuji di Docker Desktop (linux/amd64), belum di VPS. Coba dulu di server uji sebelum dipakai untuk perkuliahan.

1. **Server.** Ubuntu 24.04, sedikitnya 2 vCPU, RAM 4 GB, dan disk 40 GB. Pasang Docker Engine dan plugin Compose dari dokumentasi resmi Docker. Arahkan domain ke alamat server.
2. **Kode.** Salin folder ini ke server, misalnya `/opt/permata`.
3. **Pengaturan.** `cp .env.example .env && chmod 600 .env`, lalu isi:
   - `APP_URL` dan `AUTH_URL`: alamat HTTPS yang sama, tanpa garis miring di akhir.
   - `AUTH_SECRET`, `CRON_SECRET`, `POSTGRES_PASSWORD`: buat dengan perintah di `.env.example`.
   - Email (Resend atau SMTP) atau Google OAuth lewat `/developer`. **Salah satu wajib ada**: mahasiswa dan dosen baru membuat akun lewat tautan email atau Google.
4. **Jalankan.** `docker compose up -d --build`. Migrasi dan seed berjalan sendiri. Periksa dengan `docker compose ps` dan `curl http://127.0.0.1:3000/api/health`.
5. **HTTPS.** Aplikasi hanya mendengarkan di `127.0.0.1:3000`. Contoh Caddy, dengan tepat satu proxy di depan aplikasi:

   ```
   permata.contoh.ac.id {
       encode zstd gzip
       reverse_proxy 127.0.0.1:3000
   }
   ```

   Bila log akses diaktifkan, samarkan alamat `/validasi/*` karena memuat token undangan. Pembatas percobaan membaca entri terakhir `X-Forwarded-For`; jangan menambah proxy kedua tanpa menyesuaikannya.
6. **Google OAuth (opsional).** Authorized redirect URI: `{APP_URL}/api/auth/callback/google`.
7. **Turnstile.** Isi kedua kuncinya di `/developer`. Tanpa keduanya, formulir Cerita Penerapan tertutup di produksi.

### Image pribadi dengan konfigurasi Developer

```
npx tsx scripts/export-config.mts docker/developer.json
docker build -t permata:dasar .
docker build -f docker/Dockerfile.pribadi -t permata:1 docker
```

Hapus `docker/developer.json` setelah selesai. Image ini hanya terbaca bersama `AUTH_SECRET` yang sama, dan tidak boleh diunggah ke registry publik.

### Pembaruan dan cadangan

- Pembaruan: ganti kode, lalu `docker compose up -d --build`. Rubrik yang sudah disunting tidak ditimpa.
- Cadangan harian: `docker compose exec -T postgres pg_dump -U permata -Fc permata > permata-$(date +%F).dump`. Simpan salinannya di luar server dan coba pulihkan secara berkala dengan `pg_restore`.
- Jalankan satu kontainer `app` saja. Pembatas percobaan disimpan di memori proses.

### Yang perlu diisi sebelum dibuka untuk umum

- Data pengutipan dan kontak: `src/components/publik/sitasi.ts`.
- Rubrik resmi: `/admin/rubrik`. Isi awal masih draf.
- URL video tiap unit: menu Susun materi. Sebelum diisi, unit memakai papan teks bergerak.

## Pemeriksaan

| Perintah | Isi |
| --- | --- |
| `npm test` | Unit test mesin aturan |
| `npm run test:integration` | Uji server dengan database `permata_test` yang selalu dibuat ulang |
| `npm run test:d1` | Uji server yang sama di atas SQLite dengan batas D1 |
| `npm run test:sync` | Salinan, perpindahan, dan penggabungan Supabase dan D1 |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |

## Tempat penting

- `src/lib/pedagogy-rules.ts`: satu-satunya sumber rumus dan gerbang. Server wajib memanggilnya sebelum menulis data.
- `src/server/seed/content.ts`: draf rubrik. Setelah masuk database, isinya diubah lewat `/admin/rubrik`.
- `assets-src/build_permata.py`: sumber model 3D (Blender). Hasilnya `public/models/permata.glb`.
- `src/server/access.ts`: hak akses dan pemisahan data Demo dari data nyata.

## Cloudflare R2

Dipakai untuk berkas produk tim sampai 200 MB dan lampiran cerita. Buat bucket privat dan token API dengan izin baca-tulis objek untuk bucket itu saja, lalu isi di `/developer`. Pasang CORS berikut di bucket agar browser dapat mengunggah langsung (ganti alamatnya):

```json
[{ "AllowedOrigins": ["https://permata.contoh.ac.id"], "AllowedMethods": ["PUT"], "AllowedHeaders": ["*"], "MaxAgeSeconds": 3600 }]
```

Tambahkan juga aturan lifecycle untuk membatalkan unggahan multipart yang tidak selesai setelah 7 hari.
