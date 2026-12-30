<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Permata: aturan kerja

Baca `DESIGN.md` sebelum menulis UI.

## Arsitektur
- Rumus pedagogis hanya di `src/lib/pedagogy-rules.ts`. Server memutuskan; klien hanya pratinjau.
- Logika server di `src/server/<area>/*.ts` sebagai fungsi yang menerima `(db, user, input)`, bebas impor Next, supaya dapat diuji dengan PostgreSQL. Server Action tipis: `runAction(async () => { const user = await requireUser("STUDENT"); ... revalidatePath(...) })`.
- Setiap masukan divalidasi zod. Setiap kueri dibatasi ke kelas pengguna dan `isDemoSandbox` yang sama: `getStudentClass`, `getStaffClass`, `getWorkAccess`. Kunci jawaban, `authorId` telaah silang, dan token tidak pernah dikirim ke klien yang tidak berhak.
- Tulis dan hitung ulang dalam satu transaksi:
  - tontonan, kuis, bacaan, forum, segmen: `refreshUnitReadiness`
  - skor 4C, override, perpindahan tim: `refreshSkillResults`
  - evaluasi tahap, validasi, bahaya selesai: `refreshWorkStatus`
- Status faset dibaca lewat `getMeetingFacets`.
- Kerangka LMS: `src/components/lms/`. Permata: `src/components/permata/`.

## Pemilik berkas selama pembangunan paralel
| Area | Berkas |
|---|---|
| Koordinator | `package.json`, `prisma/`, `src/auth.ts`, `src/lib/`, berkas langsung di `src/server/`, `src/components/lms/`, `src/app/{layout.tsx,globals.css,masuk,akun,api}`, `*.md`, konfigurasi |
| Permata 3D | `src/components/permata/`, `public/models/`, `assets-src/` |
| Website publik | `src/app/(publik)/`, `src/components/publik/`, `src/server/publik/`, `public/publik/` |
| Mahasiswa | `src/app/mahasiswa/`, `src/components/mahasiswa/`, `src/server/student/` |
| Dosen | `src/app/dosen/`, `src/components/dosen/`, `src/server/lecturer/` |
| Guru mitra, admin, demo | `src/app/{validasi,admin,demo}/`, `src/components/{validasi,admin,demo}/`, `src/server/{validation,admin,demo}/` |

Uji masing-masing di `tests/unit/<area>*.test.ts` dan `tests/integration/<area>*.test.ts`.
