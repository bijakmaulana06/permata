import { createHash } from "node:crypto";
import { z } from "zod";
import { SkillKey } from "@/generated/prisma/enums";
import { INDICATORS_PER_SKILL, STAGE_INDICATOR_COUNT, VALIDATION_ASPECT_COUNT } from "@/lib/pedagogy-rules";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db, Tx } from "@/server/db";
import { assertCoordinator } from "./coordinator";

/** Bagian rubrik yang disunting dan disimpan sekaligus. */
export const RUBRIC_SECTIONS = [...Object.values(SkillKey), "STAGES", "VALIDATION"] as const;
export type RubricSection = (typeof RUBRIC_SECTIONS)[number];

export interface RubricField {
  /** `<tabel>:<kunci>:<kolom>`, hanya dicocokkan dengan daftar dari database. */
  key: string;
  label: string;
  value: string;
  isLong: boolean;
}
export interface RubricGroup {
  title: string;
  hint: string;
  items: { title: string; fields: RubricField[] }[];
}
export interface RubricView {
  section: RubricSection;
  title: string;
  /** Sidik isi saat dibuka, untuk menolak penyimpanan yang menimpa suntingan orang lain. */
  version: string;
  groups: RubricGroup[];
}

const field = (key: string, label: string, value: string, isLong = true): RubricField => ({ key, label, value, isLong });

export async function listSkills(db: Db | Tx) {
  return db.skill.findMany({ orderBy: { order: "asc" }, select: { key: true, name: true } });
}

export async function getRubric(db: Db | Tx, user: CurrentUser, section: RubricSection): Promise<RubricView> {
  assertCoordinator(user);
  const { title, groups } = await loadSection(db, section);
  const values = groups.flatMap((group) => group.items.flatMap((item) => item.fields.map((f) => [f.key, f.value])));
  const version = createHash("sha256").update(JSON.stringify(values)).digest("hex").slice(0, 16);
  return { section, title, version, groups };
}

async function loadSection(db: Db | Tx, section: RubricSection): Promise<Pick<RubricView, "title" | "groups">> {
  if (section === "VALIDATION") {
    const aspects = await db.validationAspect.findMany({ orderBy: { order: "asc" } });
    return {
      title: "Validasi produk",
      groups: [
        {
          title: `${VALIDATION_ASPECT_COUNT} aspek validasi`,
          hint: "Dipakai Guru Mitra dan Dosen. Setiap aspek diberi skor 1 sampai 4, sehingga totalnya 28.",
          items: aspects.map((aspect) => ({
            title: `Aspek ${aspect.order}`,
            fields: [
              field(`aspect:${aspect.id}:name`, "Nama aspek", aspect.name, false),
              field(`aspect:${aspect.id}:description`, "Penjelasan", aspect.description),
            ],
          })),
        },
      ],
    };
  }

  if (section === "STAGES") {
    const rows = await db.stageIndicator.findMany({ orderBy: [{ stageNumber: "asc" }, { order: "asc" }] });
    return {
      title: "Evaluasi tahap",
      groups: [1, 2, 3, 4].map((stage) => ({
        title: `Tahap ${stage}`,
        hint: `${STAGE_INDICATOR_COUNT} indikator yang menentukan apakah tim boleh lanjut.`,
        items: rows
          .filter((row) => row.stageNumber === stage)
          .map((row) => ({
            title: `Indikator ${row.order}`,
            fields: [
              field(`stage:${row.id}:name`, "Nama indikator", row.name, false),
              field(`stage:${row.id}:assessor`, "Penilai", row.assessor, false),
              field(`stage:${row.id}:evidence`, "Bukti", row.evidence),
              field(`stage:${row.id}:criterion`, "Kriteria", row.criterion),
            ],
          })),
      })),
    };
  }

  const skill = await db.skill.findUniqueOrThrow({
    where: { key: section },
    include: {
      indicators: { orderBy: { order: "asc" } },
      levels: { orderBy: { score: "asc" } },
      stageFocus: { orderBy: { stageNumber: "asc" } },
    },
  });
  return {
    title: skill.name,
    groups: [
      {
        title: `${INDICATORS_PER_SKILL} indikator`,
        hint: "Setiap indikator diberi skor 1 sampai 4 oleh Dosen, rekan tim, dan mahasiswa sendiri.",
        items: skill.indicators.map((row) => ({
          title: `Indikator ${row.order}`,
          fields: [
            field(`indicator:${row.id}:name`, "Nama indikator", row.name, false),
            field(`indicator:${row.id}:description`, "Penjelasan", row.description),
          ],
        })),
      },
      {
        title: "Deskripsi tingkat",
        hint: "Pegangan penilai untuk membedakan skor 1 sampai 4.",
        items: skill.levels.map((row) => ({
          title: `Skor ${row.score}, ${row.label}`,
          fields: [field(`level:${row.score}:descriptor`, "Deskripsi", row.descriptor)],
        })),
      },
      {
        title: "Fokus tiap tahap",
        hint: "Perilaku yang diamati dan sumber buktinya.",
        items: skill.stageFocus.map((row) => ({
          title: `Tahap ${row.stageNumber}`,
          fields: [
            field(`focus:${row.stageNumber}:performance`, "Perilaku yang diamati", row.performance),
            field(`focus:${row.stageNumber}:evidence`, "Sumber bukti", row.evidence),
          ],
        })),
      },
    ],
  };
}

export const MAX_RUBRIC_TEXT = 1500;
export const rubricInputSchema = z.object({
  section: z.enum(RUBRIC_SECTIONS),
  version: z.string().max(64),
  values: z.record(z.string().max(120), z.string().trim().max(MAX_RUBRIC_TEXT)),
});

/** Hanya mengubah teks baris yang sudah ada. Jumlah indikator dan aspek tidak dapat berubah. */
export async function saveRubric(db: Db, user: CurrentUser, raw: z.input<typeof rubricInputSchema>): Promise<number> {
  assertCoordinator(user);
  if (user.isDemoSandbox) throw new AccessError(403, "Rubrik master tidak dapat diubah dalam Mode Demo.");
  const { section, version, values } = rubricInputSchema.parse(raw);

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727018)`;
    const current = await getRubric(tx, user, section);
    if (current.version !== version) {
      throw new AccessError(409, "Rubrik ini baru saja diubah koordinator lain. Salin suntingan Anda, lalu muat ulang.");
    }
    const fields = current.groups.flatMap((group) => group.items.flatMap((item) => item.fields));
    if (fields.length !== Object.keys(values).length || fields.some((item) => values[item.key] === undefined)) {
      throw new AccessError(422, "Daftar isian tidak sesuai dengan rubrik.");
    }
    const empty = fields.filter((item) => values[item.key] === "");
    if (empty.length > 0) throw new AccessError(422, `Masih ada ${empty.length} isian yang kosong.`);

    const changed = fields.filter((item) => values[item.key] !== item.value);
    for (const item of changed) {
      const [table, id, column] = item.key.split(":");
      const data = { [column]: values[item.key] };
      if (table === "aspect") await tx.validationAspect.update({ where: { id }, data });
      else if (table === "stage") await tx.stageIndicator.update({ where: { id }, data });
      else if (table === "indicator") await tx.skillIndicator.update({ where: { id }, data });
      else if (section !== "STAGES" && section !== "VALIDATION") {
        if (table === "level") {
          await tx.skillLevel.update({ where: { skillKey_score: { skillKey: section, score: Number(id) } }, data });
        } else {
          await tx.skillStageFocus.update({
            where: { skillKey_stageNumber: { skillKey: section, stageNumber: Number(id) } },
            data,
          });
        }
      }
    }
    return changed.length;
  });
}
