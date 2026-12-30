/**
 * DATA PENULIS BELUM DIISI.
 * Ganti nilai di dalam kurung siku dengan data resmi. Halaman menampilkan
 * peringatan selama masih ada tanda kurung siku di sini.
 */
export const CITATION = {
  /** Gaya APA: Nama Belakang, Inisial. */
  authorApa: "[Nama Belakang, Inisial]",
  /** Gaya IEEE: Inisial. Nama Belakang */
  authorIeee: "[Inisial. Nama Belakang]",
  year: "[Tahun]",
  title:
    "Model Permata: Flipped classroom berbasis TPACK berorientasi prinsip segmentasi dan teknologi persuasif untuk keterampilan 4C",
  institution: "[Institusi]",
  url: "[Alamat situs]",
  licence: "[Jenis lisensi]",
  contactEmail: "[Alamat email]",
};

export const APA = {
  before: `${CITATION.authorApa}. (${CITATION.year}). `,
  title: CITATION.title,
  after: ` [Situs web]. ${CITATION.institution}. ${CITATION.url}`,
};
export const IEEE = {
  before: `${CITATION.authorIeee}, “${CITATION.title},” `,
  title: CITATION.institution,
  after: `, ${CITATION.year}. [Daring]. Tersedia: ${CITATION.url}`,
};

export const isPlaceholder = (value: string) => value.includes("[");
export const CITATION_INCOMPLETE = Object.values(CITATION).some(isPlaceholder);
