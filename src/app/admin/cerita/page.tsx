import type { Metadata } from "next";
import Link from "next/link";
import { Pager, readPage } from "@/components/admin/pager";
import { AttachmentButton, StoryActions } from "@/components/admin/story-actions";
import { formatBytes, formatWib } from "@/components/validasi/format";
import type { StoryStatus } from "@/generated/prisma/enums";
import { listStories, STORIES_PER_PAGE, type StoryRow } from "@/server/admin/stories";
import { getDb } from "@/server/db";
import { requireCoordinatorPage } from "../guard";

export const metadata: Metadata = { title: "Cerita Penerapan" };

const TABS: { slug: string; status: StoryStatus; label: string; empty: string }[] = [
  {
    slug: "menunggu",
    status: "PENDING",
    label: "Menunggu",
    empty: "Tidak ada cerita yang menunggu. Kiriman baru dari website akan muncul di sini.",
  },
  { slug: "tampil", status: "APPROVED", label: "Tampil", empty: "Belum ada cerita yang tampil di website." },
  { slug: "ditolak", status: "REJECTED", label: "Ditolak", empty: "Belum ada cerita yang ditolak." },
];

function Story({ story }: { story: StoryRow }) {
  return (
    <li className="grid gap-x-12 gap-y-5 py-8 lg:grid-cols-[17rem_minmax(0,1fr)]">
      <div className="text-sm wrap-anywhere">
        <p className="text-base font-bold">{story.name}</p>
        <p>{story.role}</p>
        <p>{story.institution}</p>
        <p className="mt-2 text-ink-soft">{story.email}</p>
        <p className="text-ink-soft">Dikirim {formatWib(story.createdAt)}</p>
      </div>
      <div className="grid max-w-[68ch] gap-4">
        <h2 className="text-lg font-bold wrap-anywhere">{story.context}</h2>
        <p className="whitespace-pre-line wrap-anywhere">{story.body}</p>
        {story.attachmentName && (
          <AttachmentButton
            storyId={story.id}
            name={`${story.attachmentName}${story.attachmentSize ? ` (${formatBytes(story.attachmentSize)})` : ""}`}
          />
        )}
        {story.moderatedAt && (
          <p className="text-sm text-ink-soft">
            Terakhir diproses {story.moderatedBy && `${story.moderatedBy.name ?? story.moderatedBy.email}, `}
            {formatWib(story.moderatedAt)}
            {story.moderationNote && (
              <span className="mt-1 block whitespace-pre-line wrap-anywhere text-ink">
                Catatan: {story.moderationNote}
              </span>
            )}
          </p>
        )}
        <StoryActions key={story.status} storyId={story.id} status={story.status} />
      </div>
    </li>
  );
}

export default async function StoriesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; hal?: string }>;
}) {
  const user = await requireCoordinatorPage();
  const { status, hal } = await searchParams;
  const tab = TABS.find((item) => item.slug === status) ?? TABS[0];
  const page = readPage(hal);
  const { counts, stories } = await listStories(getDb(), user, tab.status, page);

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Cerita Penerapan</h1>
      <p className="mt-2 max-w-[60ch] text-ink-soft">
        {user.isDemoSandbox
          ? "Cerita contoh untuk simulasi. Keputusan di sini tidak mengubah website publik."
          : "Cerita baru tampil di website setelah Anda setujui. Periksa nama siswa, foto, dan data pribadi."}
      </p>
      <nav aria-label="Status cerita" className="mt-6 flex gap-6 border-b border-line">
        {TABS.map((item) => (
          <Link
            key={item.slug}
            href={`/admin/cerita?status=${item.slug}`}
            aria-current={item === tab ? "page" : undefined}
            className={`-mb-px flex min-h-12 items-center border-b-2 font-semibold tabular-nums ${
              item === tab ? "border-emerald" : "border-transparent text-ink-soft hover:text-ink"
            }`}
          >
            {item.label} ({counts[item.status]})
          </Link>
        ))}
      </nav>
      {stories.length === 0 ? (
        <p className="py-12 text-lg text-ink-soft">{tab.empty}</p>
      ) : (
        <ul className="divide-y divide-line">
          {stories.map((story) => (
            <Story key={story.id} story={story} />
          ))}
        </ul>
      )}
      <Pager
        page={page}
        total={counts[tab.status]}
        perPage={STORIES_PER_PAGE}
        hrefFor={(next) => `/admin/cerita?status=${tab.slug}&hal=${next}`}
      />
    </>
  );
}
