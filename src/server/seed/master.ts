import type { Tx } from "@/server/db";
import { SKILLS, STAGE_INDICATORS, SYNTAX_PHASES, VALIDATION_ASPECTS } from "./content";

/**
 * Mengisi master rubrik yang belum ada. Baris yang sudah ada tidak ditimpa,
 * supaya suntingan Dosen Koordinator selamat saat aplikasi dipasang ulang.
 */
export async function seedMaster(db: Tx) {
  await db.syntaxPhase.createMany({ data: SYNTAX_PHASES, skipDuplicates: true });
  await db.stageIndicator.createMany({ data: STAGE_INDICATORS, skipDuplicates: true });
  await db.validationAspect.createMany({ data: VALIDATION_ASPECTS, skipDuplicates: true });

  await db.skill.createMany({
    data: SKILLS.map(({ key, order, name }) => ({ key, order, name })),
    skipDuplicates: true,
  });
  const perSkill = <T extends object>(pick: (skill: (typeof SKILLS)[number]) => T[]) =>
    SKILLS.flatMap((skill) => pick(skill).map((row) => ({ ...row, skillKey: skill.key })));
  await db.skillIndicator.createMany({ data: perSkill((skill) => skill.indicators), skipDuplicates: true });
  await db.skillLevel.createMany({ data: perSkill((skill) => skill.levels), skipDuplicates: true });
  await db.skillStageFocus.createMany({ data: perSkill((skill) => skill.stageFocus), skipDuplicates: true });
}
