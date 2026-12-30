import type { Metadata } from "next";
import { Hedvig_Letters_Serif } from "next/font/google";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SAMPLE_TOPIC } from "@/components/publik/contoh-segmen";
import { Chapters, type Chapter } from "@/components/publik/babak";
import { SampleSegment } from "@/components/publik/coba-segmen";
import { StoryDrawer } from "@/components/publik/formulir-cerita";
import { ReadinessChecklist } from "@/components/publik/kesiapan";
import { ExampleSheet } from "@/components/publik/lembar-contoh";
import { Words } from "@/components/publik/kata";
import { Sheet } from "@/components/publik/lembar";
import { Nav } from "@/components/publik/navigasi";
import { Stage } from "@/components/publik/panggung";
import { PACKAGE_SLUG, TOOLKIT, toolkitHref } from "@/components/publik/perangkat";
import "@/components/publik/publik.css";
import { CopyButton } from "@/components/publik/salin";
import { Phases } from "@/components/publik/sintaks";
import { APA, CITATION, CITATION_INCOMPLETE, IEEE } from "@/components/publik/sitasi";
import { CameraPoint } from "@/components/publik/titik";
import { getDb } from "@/server/db";
import { listPublicStories, type PublicStory } from "@/server/publik/stories";
import { isDemoEnabled } from "@/server/env";
import { isStorageEnabled, storyFormMode } from "@/server/publik/story-form";
import { getSettings } from "@/server/settings";
import { isSetupOpen } from "@/server/setup";

export const metadata: Metadata = {
  title: { absolute: "Permata: kelas calon guru SD yang siap sebelum dimulai" },
  description:
    "Model pembelajaran untuk calon guru SD: video pendek berkuis sebelum kelas, kerja tim saat tatap muka, dan perangkat siap pakai untuk dosen.",
};

/** Huruf judul dengan sudut seperti pahatan. Hanya dimuat di website publik. */
const chiseled = Hedvig_Letters_Serif({ variable: "--font-judul", subsets: ["latin"] });

const WIDE = "mx-auto max-w-[88rem] px-5 sm:px-10";

/** Arti bentuk bangunan. Setiap bagian merujuk ke cara kerja model, bukan hiasan. */
const CHAPTERS: Chapter[] = [
  {
    id: "makna",
    anchor: "makna",
    side: "kiri",
    title: "Batu menjadi permata, sisi demi sisi",
    text: "Permata berkilau karena setiap sisinya dikerjakan. Kesiapan calon guru tumbuh dengan cara yang sama.",
  },
  {
    id: "makna-1",
    side: "kiri",
    title: "Enam belas sisi, enam belas pertemuan",
    text: "Delapan dinding bawah menopang: memahami siswa, lalu merancang. Delapan panel atap menaungi: membuat, menguji, dan membawa karya ke sekolah.",
  },
  {
    id: "makna-2",
    side: "kiri",
    title: "Cahayanya datang dari dalam",
    text: "Perpustakaan di tengah adalah persiapan sebelum kelas. Kaca membuatnya terlihat, sehingga dosen tahu siapa yang siap dan siapa yang perlu ditemani.",
  },
  {
    id: "makna-3",
    side: "kiri",
    title: "Rangkanya adalah tim",
    text: "Tidak ada sisi yang berdiri sendiri. Setiap anggota memegang satu bagian, dan bangunan tegak karena semuanya tersambung.",
  },
  {
    id: "makna-4",
    side: "kiri",
    title: "Mahkotanya terbuka",
    text: "Karya tidak berhenti di kampus. Bahan ajar yang sudah diperiksa guru mitra keluar dari sini, menuju siswa SD.",
  },
  {
    id: "landasan",
    anchor: "model",
    side: "kanan",
    title: "Tiga landasan menopang satu bangunan",
    text: "Atap, perpustakaan, dan rangka kacanya dapat dilepas satu per satu. Begitu pula cara model ini disusun.",
  },
  {
    id: "landasan-1",
    side: "kanan",
    title: "TPACK",
    text: "Isi, cara mengajar, dan teknologi diputuskan bersama. Mahasiswa menuliskan alasan untuk ketiganya pada setiap produk.",
  },
  {
    id: "landasan-2",
    side: "kanan",
    title: "Segmentasi",
    text: "Video 8 sampai 12 menit dibagi menjadi bagian 2 sampai 3 menit. Satu gagasan selesai diolah sebelum gagasan berikutnya datang.",
  },
  {
    id: "landasan-3",
    side: "kanan",
    title: "Teknologi persuasif",
    text: "Pengingat dan kemajuan yang terlihat mengajak mahasiswa bersiap. Waktu pengingat dipilih oleh mahasiswa sendiri.",
  },
];

export default async function Home() {
  await connection();
  const db = getDb();
  const [env, phases, stories] = await Promise.all([
    getSettings(),
    db.syntaxPhase.findMany({ orderBy: { number: "asc" } }),
    listPublicStories(db),
  ]);
  // Database baru di Vercel masih kosong sampai penyiapan pertama selesai.
  if (phases.length === 0 && (await isSetupOpen(db))) redirect("/siapkan");

  return (
    <Stage className={chiseled.variable}>
      <a href="#pembuka" className="button-primary fixed top-3 left-3 z-50 -translate-y-24 focus:translate-y-0">
        Lewati ke isi
      </a>
      <Nav />
      <main>
        <section id="pembuka" className="min-h-svh">
          <CameraPoint id="pembuka" />
          <div className={`${WIDE} relative flex min-h-svh flex-col pt-[6.5rem] pb-8 sm:pt-32`}>
            <h1 className="judul-1 pembuka-judul relative z-0 max-w-[11em]">
              <Words>Kelas calon guru SD, siap sebelum dimulai</Words>
            </h1>
            <p className="relative z-20 isi-besar mt-5 max-w-[30rem] sm:mt-7">
              Mahasiswa belajar lewat video pendek berkuis. Tatap muka dipakai untuk merancang bahan ajar bersama tim.
            </p>
            <div className="relative z-20 mt-6 flex flex-wrap gap-3 sm:mt-8">
              <Link href="/masuk" className="button-primary">
                Masuk ruang belajar
              </Link>
              <a href="#coba" className="button-secondary">
                Coba satu segmen
              </a>
            </div>
          </div>
        </section>

        <section id="coba" className="pb-[6svh]">
          <CameraPoint id="coba" />
          <div className={`${WIDE} relative z-20 pt-24`}>
            <SampleSegment>
              <h2 className="judul-2 singkap max-w-3xl">
                <Words>Belajar satu bagian, lalu jawab satu soal</Words>
              </h2>
              <p className="mt-4 mb-5 max-w-xl text-lg">
                Topik contoh: {SAMPLE_TOPIC}. Papan teks ini menggantikan video 2 sampai 3 menit di ruang belajar.
              </p>
            </SampleSegment>
          </div>
        </section>

        <section aria-label="Makna dan landasan">
          <Chapters chapters={CHAPTERS} />
        </section>

        <section id="sintaks" aria-label="Enam fase pembelajaran">
          <Phases phases={phases} />
        </section>

        <section id="contoh">
          <CameraPoint id="lembar" />
          <ExampleSheet phases={phases} />
          <CameraPoint id="lembar-akhir" top="calc(100% - 100svh)" />
        </section>

        <section id="perangkat" className="malam">
          <CameraPoint id="perangkat" />
          <div className={`${WIDE} relative z-20 pt-[18svh] pb-14 lg:pt-28`}>
            <div className="kabut max-w-2xl lg:max-w-[28rem] xl:max-w-[42rem]">
              <h2 className="judul-2 singkap">
                <Words>Perangkat untuk kelas Anda</Words>
              </h2>
              <p className="redup mt-5 max-w-lg text-lg">
                Semua berkas dapat disunting dan masih berupa draf. Sesuaikan isinya dengan mata kuliah Anda sebelum dipakai.
              </p>
              <a href={toolkitHref(PACKAGE_SLUG)} download className="tombol-terang mt-7">
                Unduh paket lengkap (ZIP)
              </a>
              <ul className="mt-9">
                {TOOLKIT.map((item) => (
                  <li key={item.slug} className="border-t border-white/25">
                    <a href={toolkitHref(item.slug)} download className="group grid grid-cols-[1fr_auto] items-baseline gap-x-6 py-3.5">
                      <span className="text-lg font-semibold group-hover:underline group-hover:underline-offset-4">{item.title}</span>
                      <span className="font-medium">Unduh {item.format}</span>
                      <span className="redup col-span-2 sm:col-span-1">{item.use}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className={`${WIDE} relative z-20 flex min-h-svh items-center pt-[14svh] pb-10 lg:justify-end lg:pt-24`}>
            <CameraPoint id="kesiapan" />
            <div className="kabut kabut-kanan max-w-xl lg:w-[46%]">
              <h3 className="judul-2 singkap">
                <Words>Apakah kelas Anda siap?</Words>
              </h3>
              <p className="redup mt-4 mb-7 text-lg">Centang yang sudah tersedia. Lampu perpustakaan ikut menyala lebih terang.</p>
              <ReadinessChecklist />
            </div>
          </div>
        </section>

        <section id="cerita" className="malam">
          <CameraPoint id="cerita" />
          <div className={`${WIDE} relative z-20 flex flex-col justify-start pt-20 pb-[32svh] lg:min-h-svh lg:justify-center lg:py-28`}>
            <div className="kabut max-w-2xl">
              <h2 className="judul-2 singkap">
                <Words>Cerita dari kelas yang menerapkannya</Words>
              </h2>
              {stories.length === 0 && (
                <p className="redup mt-5 max-w-lg text-lg">
                  Belum ada cerita yang disetujui untuk ditampilkan. Bila Anda sudah mencoba model ini, cerita Anda dapat menjadi yang pertama.
                </p>
              )}
              <div className="mt-7">
                <StoryDrawer mode={storyFormMode(env, process.env.NODE_ENV)} attachments={isStorageEnabled(env)} />
              </div>
            </div>
            {stories.length > 0 && <Stories stories={stories} />}
          </div>
          <CameraPoint id="cerita-akhir" top="100%" />
        </section>

        <section id="kutip">
          <Sheet className="min-h-[108svh]">
            <div className={`${WIDE} grid gap-x-20 gap-y-8 pt-24 pb-16 lg:min-h-[108svh] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:content-center`}>
              <div>
                <h2 className="judul-2 singkap">
                  <Words>Mengutip dan memakai Permata</Words>
                </h2>
                {CITATION_INCOMPLETE && (
                  <p className="mt-5 max-w-md font-medium text-[#8f4306]">
                    Bagian dalam kurung siku menunggu data resmi penulis. Lengkapi sebelum memakainya dalam karya ilmiah.
                  </p>
                )}
              </div>
              <dl className="space-y-8 text-lg">
                <div>
                  <dt className="text-lg font-bold">APA</dt>
                  <dd className="mt-1 break-words">
                    {APA.before}
                    <i>{APA.title}</i>
                    {APA.after}
                    <br />
                    <CopyButton text={APA.before + APA.title + APA.after} label="Salin kutipan APA" />
                  </dd>
                </div>
                <div>
                  <dt className="text-lg font-bold">IEEE</dt>
                  <dd className="mt-1 break-words">
                    {IEEE.before}
                    <i>{IEEE.title}</i>
                    {IEEE.after}
                    <br />
                    <CopyButton text={IEEE.before + IEEE.title + IEEE.after} label="Salin kutipan IEEE" />
                  </dd>
                </div>
                <div>
                  <dt className="text-lg font-bold">Izin penggunaan</dt>
                  <dd className="mt-1">
                    Dosen boleh memakai dan menyesuaikan perangkat untuk mata kuliahnya dengan mencantumkan sumber. Lisensi: {CITATION.licence}. Kontak:{" "}
                    {CITATION.contactEmail}.
                  </dd>
                </div>
              </dl>
            </div>
          </Sheet>
          <CameraPoint id="kutip" top="calc(100% - 200svh)" />
          <div className="relative min-h-svh">
            <CameraPoint id="pintu" />
            <div className={`${WIDE} relative z-20 min-h-svh pt-28 pb-8 sm:pt-32`}>
              <div className="kabut kabut-pendek">
              <h2 className="judul-1 singkap max-w-[9em]">
                <Words>Pintunya sudah terbuka</Words>
              </h2>
              <p className="isi-besar mt-6 max-w-md">
                {isDemoEnabled()
                  ? "Masuk dengan akun Anda, atau lihat ruang belajar lewat data simulasi tanpa membuat akun."
                  : "Masuk dengan akun Anda untuk membuka ruang belajar."}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href="/masuk" className="button-primary">
                  Masuk ruang belajar
                </Link>
                {isDemoEnabled() && (
                  <Link href="/demo" prefetch={false} className="button-secondary">
                    Buka mode demo
                  </Link>
                )}
              </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </Stage>
  );
}

function Stories({ stories }: { stories: PublicStory[] }) {
  return (
    <ul className="mt-14 grid gap-x-14 gap-y-12 pb-24 lg:grid-cols-2">
      {stories.map((story, i) => (
        <li key={story.id} className={`kabut ${i === 0 ? "lg:col-span-2 lg:max-w-4xl" : ""}`}>
          <blockquote className={`whitespace-pre-line ${i === 0 ? "text-2xl leading-snug font-semibold sm:text-3xl" : "text-lg"}`}>{story.body}</blockquote>
          <p className="mt-4 font-semibold">{story.name}</p>
          <p className="redup">
            {story.role}, {story.institution}. {story.context}
          </p>
        </li>
      ))}
    </ul>
  );
}
