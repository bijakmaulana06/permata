"use client";

import { useState } from "react";
import { improvementAction } from "@/app/mahasiswa/actions";
import type { ImprovementView, PortfolioView } from "@/server/student/portfolio";
import { score2, shortDate } from "./format";
import { ErrorText } from "./ui";
import { useAction } from "./use-action";

export function ImprovementForm({
  item,
  meetings,
  isReadOnly,
  now,
}: {
  item: ImprovementView;
  meetings: PortfolioView["meetings"];
  isReadOnly: boolean;
  now: number;
}) {
  const { run, isPending, error } = useAction();
  const [isEditing, setIsEditing] = useState(item.submittedAt === null && !isReadOnly);
  const label = (meeting: PortfolioView["meetings"][number]) => `Pertemuan ${meeting.number}: ${meeting.shortTitle}`;
  const upcoming = meetings.filter((meeting) => !meeting.startsAt || meeting.startsAt.getTime() > now || label(meeting) === item.visibleAt);

  return (
    <article className="border-l-2 border-amber pl-5">
      <h3 className="text-lg font-bold">
        {item.skill}, tahap {item.stageNumber}
      </h3>
      <p className="mt-1 text-ink-soft">
        {item.score === null ? "Diminta oleh dosen Anda." : `Skor akhir ${score2(item.score)}, target ${score2(item.target)}.`}
      </p>
      {item.requestNote && <p className="mt-2">Catatan dosen: {item.requestNote}</p>}
      {isEditing ? (
        <form
          className="mt-4 grid max-w-[60ch] gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            run(
              () => improvementAction({ id: item.id, action: form.get("action"), meetingId: form.get("meetingId") }),
              () => setIsEditing(false),
            );
          }}
        >
          <label className="grid gap-2 font-semibold">
            Yang akan saya lakukan
            <textarea name="action" required minLength={10} maxLength={1000} rows={3} defaultValue={item.action ?? ""} className="field py-3 font-normal" />
          </label>
          <label className="grid gap-2 font-semibold">
            Hasilnya akan terlihat pada
            <select
              name="meetingId"
              required
              defaultValue={meetings.find((meeting) => label(meeting) === item.visibleAt)?.id ?? ""}
              className="field font-normal"
            >
              <option value="" disabled>
                Pilih pertemuan
              </option>
              {upcoming.map((meeting) => (
                <option key={meeting.id} value={meeting.id}>
                  {label(meeting)}
                  {meeting.startsAt ? ` (${shortDate(meeting.startsAt)})` : ""}
                </option>
              ))}
            </select>
          </label>
          <ErrorText>{error}</ErrorText>
          <button className="button-primary justify-self-start" disabled={isPending}>
            {isPending ? "Menyimpan…" : "Simpan tindakan"}
          </button>
        </form>
      ) : item.action ? (
        <div className="mt-3">
          <p className="max-w-[60ch] whitespace-pre-line">{item.action}</p>
          <p className="mt-1 text-ink-soft">Terlihat pada {item.visibleAt}</p>
          {!isReadOnly && (
            <button className="mt-1 min-h-11 font-semibold underline underline-offset-4" onClick={() => setIsEditing(true)}>
              Ubah tindakan
            </button>
          )}
        </div>
      ) : (
        <p className="mt-3">Belum ada tindakan yang ditulis.</p>
      )}
    </article>
  );
}
