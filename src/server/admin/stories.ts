import { z } from "zod";
import type { StoryStatus } from "@/generated/prisma/enums";
import { AccessError, type CurrentUser } from "@/server/access";
import type { Db } from "@/server/db";
import type { Storage } from "@/server/storage";
import { assertCoordinator } from "./coordinator";

export const STORIES_PER_PAGE = 20;

/** Koordinator demo hanya melihat cerita simulasi, koordinator nyata hanya cerita nyata. */
export async function listStories(db: Db, user: CurrentUser, status: StoryStatus, page = 1) {
  assertCoordinator(user);
  const scope = { isDemoSandbox: user.isDemoSandbox };
  const [groups, stories] = await Promise.all([
    db.story.groupBy({ by: ["status"], where: scope, _count: true }),
    db.story.findMany({
      where: { ...scope, status },
      // Antrean dilayani dari yang paling lama menunggu.
      orderBy: status === "PENDING" ? { createdAt: "asc" } : [{ moderatedAt: "desc" }, { createdAt: "desc" }],
      skip: (page - 1) * STORIES_PER_PAGE,
      take: STORIES_PER_PAGE,
      omit: { attachmentKey: true },
      include: { moderatedBy: { select: { name: true, email: true } } },
    }),
  ]);
  const counts: Record<StoryStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
  for (const group of groups) counts[group.status] = group._count;
  return { counts, stories };
}
export type StoryRow = Awaited<ReturnType<typeof listStories>>["stories"][number];

export const moderationSchema = z.object({
  storyId: z.string().min(1).max(100),
  decision: z.enum(["APPROVE", "REJECT", "UNPUBLISH"]),
  note: z.string().trim().max(1000).default(""),
});

const TRANSITIONS: Record<z.output<typeof moderationSchema>["decision"], { from: StoryStatus[]; to: StoryStatus }> = {
  APPROVE: { from: ["PENDING", "REJECTED"], to: "APPROVED" },
  REJECT: { from: ["PENDING"], to: "REJECTED" },
  UNPUBLISH: { from: ["APPROVED"], to: "PENDING" },
};

export async function moderateStory(
  db: Db,
  user: CurrentUser,
  raw: z.input<typeof moderationSchema>,
  now = new Date(),
): Promise<StoryStatus> {
  assertCoordinator(user);
  const { storyId, decision, note } = moderationSchema.parse(raw);
  if (decision === "REJECT" && note === "") throw new AccessError(422, "Tulis alasan penolakan terlebih dahulu.");

  const { from, to } = TRANSITIONS[decision];
  const scope = { id: storyId, isDemoSandbox: user.isDemoSandbox };
  const { count } = await db.story.updateMany({
    where: { ...scope, status: { in: from } },
    data: { status: to, moderationNote: note || null, moderatedById: user.id, moderatedAt: now },
  });
  if (count === 0) {
    const exists = await db.story.count({ where: scope });
    throw exists
      ? new AccessError(409, "Cerita ini baru saja diproses koordinator lain. Muat ulang antrean.")
      : new AccessError(404, "Cerita tidak ditemukan.");
  }
  return to;
}

export async function getStoryAttachmentUrl(db: Db, storage: () => Storage | Promise<Storage>, user: CurrentUser, storyId: string) {
  assertCoordinator(user);
  const story = await db.story.findFirst({ where: { id: storyId, isDemoSandbox: user.isDemoSandbox } });
  if (!story?.attachmentKey) throw new AccessError(404, "Lampiran tidak ditemukan.");
  return (await storage()).signDownload(story.attachmentKey, story.attachmentName ?? "lampiran");
}
