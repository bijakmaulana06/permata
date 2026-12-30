import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { SAMPLE_TOPIC } from "@/components/publik/contoh-segmen";
import { SampleSegment } from "@/components/publik/coba-segmen";
import { StoryDrawer } from "@/components/publik/formulir-cerita";
import { ReadinessChecklist } from "@/components/publik/kesiapan";
import { ExampleSheet } from "@/components/publik/lembar-contoh";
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

const WIDE = "mx-auto max-w-[88rem] px-5 sm:px-10";

/** Arti bentuk bangunan. Setiap bagian merujuk ke cara kerja model, bukan hiasan. */
const MEANINGS = [
  {
    id: "makna-1",
    title: "Enam belas sisi, enam belas pertemuan",
    text: "Delapan dinding bawah menopang: memahami siswa, lalu merancang. Delapan panel atap menaungi: membuat, menguji, dan membawa karya ke sekolah.",
  },
  {
    id: "makna-2",
    title: "Cahayanya datang dari dalam",
    text: "Perpustakaan di tengah adalah persiapan sebelum kelas. Kaca membuatnya terlihat, sehingga dosen tahu siapa yang siap dan siapa yang perlu ditemani.",
  },
  {
    id: "makna-3",
    title: "Rangkanya adalah tim",
    text: "Tidak ada sisi yang berdiri sendiri. Setiap anggota memegang satu bagian, dan bangunan tegak karena semuanya tersambung.",
  },
  {
    id: "makna-4",
    title: "Mahkotanya terbuka",
    text: "Karya tidak berhenti di kampus. Bahan ajar yang sudah diperiksa guru mitra keluar dari sini, menuju siswa SD.",
  },
];

const PILLARS = [
  {
    id: "landasan-1",
    title: "TPACK",
    text: "Isi, cara mengajar, dan teknologi diputuskan bersama. Mahasiswa menuliskan alasan untuk ketiganya pada setiap produk.",
  },
  {
    id: "landasan-2",
    title: "Segmentasi",
    text: "Video 8 sampai 12 menit dibagi menjadi bagian 2 sampai 3 menit. Satu gagasan selesai diolah sebelum gagasan berikutnya datang.",
  },
  {
    id: "landasan-3",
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
  // Database baru di Workers masih kosong sampai penyiapan pertama selesai.
  if (phases.length === 0 && (await isSetupOpen(db))) redirect("/siapkan");

  return (
    <Stage>
      <a href="#pembuka" className="button-primary fixed top-3 left-3 z-50 -translate-y-24 focus:translate-y-0">
        Lewati ke isi
      </a>
      <Nav />
      <main>
        <section id="pembuka" className="min-h-[118svh]">
          <CameraPoint id="pembuka" />
          <div className={`${WIDE} relative flex min-h-svh flex-col pt-[6.5rem] pb-8 sm:pt-32`}>
            <h1 className="judul-1 relative z-0 max-w-[10.5em]">Kelas calon guru SD, siap sebelum dimulai</h1>
            <p className="relative z-20 mt-5 max-w-[30rem] text-[1.0625rem] leading-relaxed sm:mt-7 sm:text-xl">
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

        <section id="coba" className="pb-[20svh]">
          <CameraPoint id="coba" />
          <div className={`${WIDE} relative z-20 pt-24`}>
            <SampleSegment>
              <h2 className="judul-2 max-w-3xl">Belajar satu bagian, lalu jawab satu soal</h2>
              <p className="mt-4 mb-5 max-w-xl text-lg">
                Topik contoh: {SAMPLE_TOPIC}. Papan teks ini menggantikan video 2 sampai 3 menit di ruang belajar.
              </p>
            </SampleSegment>
          </div>
        </section>

        <section id="makna" className="pb-[30svh]">
          <CameraPoint id="makna" />
          <div className={`${WIDE} relative z-20`}>
            <div className="flex min-h-[130svh] items-start pt-[58svh] lg:pt-[32svh]">
              <div className="kabut max-w-xl lg:max-w-[27rem] xl:max-w-xl">
                <h2 className="judul-2">Batu menjadi permata, sisi demi sisi</h2>
                <p className="mt-5 max-w-md text-lg sm:text-xl">
                  Permata berkilau karena setiap sisinya dikerjakan. Kesiapan calon guru tumbuh dengan cara yang sama.
                </p>
              </div>
            </div>
            {MEANINGS.map((meaning) => (
              <div key={meaning.id} className="relative flex min-h-[110svh] items-end pb-[22svh] lg:items-center lg:pb-[10svh]">
                <CameraPoint id={meaning.id} />
                <div className="kabut max-w-xl lg:max-w-[27rem] xl:max-w-xl">
                  <h3 className="judul-2">{meaning.title}</h3>
                  <p className="mt-5 max-w-md text-lg sm:text-xl">{meaning.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="model">
          <CameraPoint id="landasan" />
          <div className={`${WIDE} relative z-20`}>
            <div className="flex min-h-svh items-end pb-[12svh] lg:items-center lg:justify-end lg:pb-0">
              <h2 className="judul-2 kabut kabut-kanan max-w-xl lg:w-[46%]">Tiga landasan menopang satu bangunan</h2>
            </div>
            {PILLARS.map((pillar) => (
              <div key={pillar.id} className="relative flex min-h-svh items-end pb-[12svh] lg:items-center lg:justify-end lg:pb-0">
                <CameraPoint id={pillar.id} />
                <div className="kabut kabut-kanan max-w-xl lg:w-[46%]">
                  <h3 className="judul-2">{pillar.title}</h3>
                  <p className="mt-5 max-w-md text-lg sm:text-xl">{pillar.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="sintaks" aria-label="Enam fase pembelajaran">
          <div className={`${WIDE} relative z-20 flex min-h-[70svh] items-end pb-[10svh]`}>
            <h2 className="judul-2 kabut max-w-2xl">Enam fase, sebelum sampai sesudah kelas</h2>
          </div>
          <Phases phases={phases} />
        </section>

        <section id="contoh" className="pt-[60svh]">
          <CameraPoint id="lembar" top="40svh" />
          <ExampleSheet phases={phases} />
          <CameraPoint id="lembar-akhir" top="calc(100% - 100svh)" />
        </section>

        <section id="perangkat" className="malam">
          <CameraPoint id="perangkat" />
          <div className={`${WIDE} relative z-20 pt-[52svh] pb-24 lg:pt-32`}>
            <div className="kabut max-w-2xl lg:max-w-[28rem] xl:max-w-[42rem]">
              <h2 className="judul-2">Perangkat untuk kelas Anda</h2>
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
          <div className={`${WIDE} relative z-20 flex min-h-[120svh] items-center pt-[46svh] pb-16 lg:justify-end lg:pt-16`}>
            <CameraPoint id="kesiapan" />
            <div className="kabut kabut-kanan max-w-xl lg:w-[46%]">
              <h3 className="judul-2">Apakah kelas Anda siap?</h3>
              <p className="redup mt-4 mb-7 text-lg">Centang yang sudah tersedia. Lampu perpustakaan ikut menyala lebih terang.</p>
              <ReadinessChecklist />
            </div>
          </div>
        </section>

        <section id="cerita" className="malam">
          <CameraPoint id="cerita" />
          <div className={`${WIDE} relative z-20 min-h-[150svh] pt-28 pb-[70svh] lg:pt-32`}>
            <div className="kabut max-w-2xl">
              <h2 className="judul-2">Cerita dari kelas yang menerapkannya</h2>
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
          <CameraPoint id="cerita-akhir" top="calc(100% - 100svh)" />
        </section>

        <section id="kutip" className="lg:scroll-mt-[-32svh]">
          <CameraPoint id="kutip" top="32svh" />
          <div className={`${WIDE} relative z-20 min-h-[130svh] pt-[56svh] pb-[20svh] lg:pt-[46svh]`}>
            <div className="kabut max-w-2xl lg:max-w-[28rem] xl:max-w-[42rem]">
              <h2 className="judul-2">Mengutip dan memakai Permata</h2>
              {CITATION_INCOMPLETE && (
                <p className="mt-5 max-w-xl font-medium text-[#8f4306]">
                  Bagian dalam kurung siku menunggu data resmi penulis. Lengkapi sebelum memakainya dalam karya ilmiah.
                </p>
              )}
              <dl className="mt-7 space-y-6">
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
          </div>
          <div className="relative min-h-svh">
            <CameraPoint id="pintu" />
            <div className={`${WIDE} relative z-20 min-h-svh pt-28 pb-8 sm:pt-32`}>
              <div className="kabut kabut-pendek">
              <h2 className="judul-1 max-w-[9em]">Pintunya sudah terbuka</h2>
              <p className="mt-6 max-w-md text-lg sm:text-xl">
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
