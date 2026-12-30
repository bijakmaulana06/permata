"use client";

import { useState } from "react";
import {
  createTeacherInvite,
  evaluateWork,
  requestRevision,
  resolveHazard,
  revokeTeacherInvite,
  saveValidation,
} from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import {
  evaluateStageGate,
  evaluateTeacherValidation,
  FEASIBILITY_LABEL,
  STAGE_INDICATOR_COUNT,
  STAGE_PASS_PERCENT,
  VALIDATION_ASPECT_COUNT,
} from "@/lib/pedagogy-rules";
import type { WorkReview } from "@/server/lecturer/evaluation";
import { formatNumber, formatWibShort } from "@/server/lecturer/format";
import { ConfirmDialog, CopyButton, ScoreRow, useServerAction, useUnsavedWarning } from "./client";
import { Status, type Tone } from "./ui";

const LEVELS = ["belum tampak", "mulai tampak", "tampak baik", "tampak sangat baik"];
const fill = (count: number) => Array<number | null>(count).fill(null);

export function GateForm({
  classId,
  workId,
  indicators,
  isReassessment,
  blockedReason,
}: {
  classId: string;
  workId: string;
  indicators: WorkReview["indicators"];
  isReassessment: boolean;
  /** Terisi bila produk ini belum atau tidak lagi dapat dinilai. */
  blockedReason: string | null;
}) {
  const [scores, setScores] = useState(() => fill(indicators.length));
  const [note, setNote] = useState("");
  const { state, pending, run } = useServerAction();
  const filled = scores.filter((score) => score !== null);
  const preview = filled.length === STAGE_INDICATOR_COUNT ? evaluateStageGate(filled) : null;
  const needsNote = preview !== null && !preview.passed && note.trim().length < 5;
  useUnsavedWarning(filled.length > 0);

  if (blockedReason) {
    return (
      <>
        <p className="text-ink-soft">{blockedReason}</p>
        <FormNote state={state} />
        <ul className="mt-3 border-t border-line">
          {indicators.map((indicator) => (
            <li key={indicator.id} className="grid grid-cols-[1fr_auto] gap-x-4 border-b border-line py-2.5">
              <span>
                <span className="font-semibold">{indicator.name}</span>
                <span className="block text-sm text-ink-soft">{indicator.criterion}</span>
              </span>
              <strong className="tabular-nums">{indicator.score ?? "Belum"}</strong>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <form
      data-score-sheet
      onSubmit={(event) => {
        event.preventDefault();
        run(
          () =>
            evaluateWork(classId, {
              workId,
              scores: indicators.map(({ id }, i) => ({ indicatorId: id, score: scores[i]! })),
              note,
            }),
          () => {
            setScores(fill(indicators.length));
            setNote("");
          },
        );
      }}
    >
      {isReassessment && <p className="mb-2 text-sm text-ink-soft">Produk ini sudah diperbaiki. Nilai kelima indikator dari awal.</p>}
      {indicators.map((indicator, i) => (
        <ScoreRow
          key={indicator.id}
          name={indicator.id}
          label={indicator.name}
          description={
            <>
              {indicator.criterion} <span className="block">Bukti: {indicator.evidence}</span>
              {isReassessment && indicator.score !== null && <span className="block">Putaran lalu: {indicator.score}</span>}
            </>
          }
          levels={LEVELS}
          value={scores[i]}
          onChange={(score) => setScores((current) => current.map((value, n) => (n === i ? score : value)))}
        />
      ))}
      <div role="status" className="border-t border-line py-4">
        {preview ? (
          <>
            <p className="text-2xl font-bold tracking-tight tabular-nums">Capaian {preview.percent}%</p>
            <Status tone={preview.passed ? "done" : "warn"}>{preview.passed ? "Boleh lanjut" : "Tim akan tertahan"}</Status>
            {!preview.passed && (
              <p className="text-sm text-ink-soft">
                {preview.hasScoreOne ? "Ada indikator berskor 1." : `Capaian di bawah ${STAGE_PASS_PERCENT}%.`}
              </p>
            )}
          </>
        ) : (
          <p className="text-sm text-ink-soft">
            {filled.length} dari {STAGE_INDICATOR_COUNT} indikator terisi. Tim lanjut bila capaian sedikitnya {STAGE_PASS_PERCENT}% dan
            tidak ada skor 1.
          </p>
        )}
      </div>
      <label className="block text-sm font-semibold">
        Catatan untuk tim
        <textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={3000}
          required={preview !== null && !preview.passed}
          className="field mt-1 px-3 py-2 text-base font-normal"
        />
        {needsNote && <span className="mt-1 block font-medium text-amber">Tulis apa yang harus diperbaiki tim.</span>}
      </label>
      <button className="button-primary mt-4 w-full disabled:opacity-60" disabled={pending || !preview || needsNote}>
        {pending ? "Menyimpan" : preview && !preview.passed ? "Simpan dan tahan tim" : "Simpan keputusan tahap"}
      </button>
      <FormNote state={state} />
    </form>
  );
}

export function RevisionRequest({ classId, workId }: { classId: string; workId: string }) {
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const { state, pending, run } = useServerAction();
  return (
    <div className="mt-4 border-t border-line pt-3">
      {open ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () => requestRevision(classId, { workId, feedback }),
              () => {
                setOpen(false);
                setFeedback("");
              },
            );
          }}
        >
          <label className="block text-sm font-semibold">
            Perbaikan yang diminta
            <textarea
              autoFocus
              required
              minLength={5}
              maxLength={3000}
              rows={3}
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              className="field mt-1 px-3 py-2 text-base font-normal"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-3">
            <button className="button-secondary disabled:opacity-60" disabled={pending}>
              Kirim permintaan
            </button>
            <button type="button" className="min-h-11 px-2 font-semibold underline underline-offset-4" onClick={() => setOpen(false)}>
              Batal
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="min-h-11 text-left font-semibold underline underline-offset-4" onClick={() => setOpen(true)}>
          Minta perbaikan tanpa menilai
        </button>
      )}
      <FormNote state={state} />
    </div>
  );
}

export function HazardPanel({
  classId,
  workId,
  hazards,
  disabled,
}: {
  classId: string;
  workId: string;
  hazards: readonly { id: string; by: string; note: string | null; submittedAt: Date }[];
  disabled: boolean;
}) {
  if (hazards.length === 0) return null;
  return (
    <section aria-label="Laporan bahaya" className="mb-8 border-l-4 border-amber bg-surface px-5 py-4">
      <h2 className="text-xl font-bold tracking-tight">Produk ini dilaporkan membahayakan siswa</h2>
      <p className="mt-1 max-w-[68ch] text-ink-soft">
        Tim wajib memperbaiki materinya. Tuntaskan laporan setelah Anda memastikan bahayanya sudah hilang.
      </p>
      {hazards.map((hazard) => (
        <HazardForm key={hazard.id} classId={classId} workId={workId} hazard={hazard} disabled={disabled} />
      ))}
    </section>
  );
}

function HazardForm({
  classId,
  workId,
  hazard,
  disabled,
}: {
  classId: string;
  workId: string;
  hazard: { id: string; by: string; note: string | null; submittedAt: Date };
  disabled: boolean;
}) {
  const [note, setNote] = useState("");
  const { state, pending, run } = useServerAction();
  return (
    <form
      className="mt-4 border-t border-line pt-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => resolveHazard(classId, { workId, validationId: hazard.id, note }));
      }}
    >
      <p className="font-semibold">
        {hazard.by}, {formatWibShort(hazard.submittedAt)}
      </p>
      <p>{hazard.note}</p>
      {!disabled && (
        <>
          <label className="mt-3 block max-w-2xl text-sm font-semibold">
            Bagaimana bahaya ini diselesaikan?
            <textarea
              required
              minLength={10}
              maxLength={2000}
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="field mt-1 px-3 py-2 text-base font-normal"
            />
          </label>
          <button className="button-secondary mt-3 disabled:opacity-60" disabled={pending || note.trim().length < 10}>
            Tandai bahaya sudah tuntas
          </button>
        </>
      )}
      <FormNote state={state} />
    </form>
  );
}

export function ValidationForm({
  classId,
  workId,
  aspects,
  previous,
}: {
  classId: string;
  workId: string;
  aspects: WorkReview["aspects"];
  /** Skor Dosen terakhir, menjadi titik awal penilaian ulang. */
  previous: readonly { score: number | null; suggestion: string | null }[] | null;
}) {
  const [rows, setRows] = useState(() =>
    aspects.map((_, i) => ({ score: previous?.[i].score ?? null, suggestion: previous?.[i].suggestion ?? "" })),
  );
  const { state, pending, run } = useServerAction();
  const scores = rows.flatMap((row) => row.score ?? []);
  const preview = scores.length === VALIDATION_ASPECT_COUNT ? evaluateTeacherValidation(scores, false) : null;
  const patch = (index: number, data: Partial<(typeof rows)[number]>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...data } : row)));
  return (
    <form
      data-score-sheet
      onSubmit={(event) => {
        event.preventDefault();
        run(() =>
          saveValidation(classId, {
            workId,
            scores: aspects.map((aspect, i) => ({ aspectId: aspect.id, score: rows[i].score!, suggestion: rows[i].suggestion })),
          }),
        );
      }}
    >
      {aspects.map((aspect, i) => (
        <div key={aspect.id}>
          <ScoreRow
            name={`aspek-${aspect.id}`}
            label={aspect.name}
            description={aspect.description}
            levels={["kurang", "cukup", "baik", "sangat baik"]}
            value={rows[i].score}
            onChange={(score) => patch(i, { score })}
          />
          <input
            aria-label={`Saran untuk ${aspect.name}`}
            placeholder="Saran (boleh kosong)"
            maxLength={1000}
            value={rows[i].suggestion}
            onChange={(event) => patch(i, { suggestion: event.target.value })}
            className="field mb-3 min-h-11 px-3"
          />
        </div>
      ))}
      <p role="status" className="border-t border-line pt-3 font-semibold">
        {preview
          ? `${formatNumber(preview.percent)}%, ${FEASIBILITY_LABEL[preview.category]}`
          : `${scores.length} dari ${VALIDATION_ASPECT_COUNT} aspek terisi`}
      </p>
      <button className="button-secondary mt-3 disabled:opacity-60" disabled={pending || !preview}>
        {pending ? "Menyimpan" : "Simpan validasi Dosen"}
      </button>
      <FormNote state={state} />
    </form>
  );
}

const INVITE_STATE: Record<WorkReview["invites"][number]["state"], { tone: Tone; label: string }> = {
  ACTIVE: { tone: "active", label: "Menunggu validasi" },
  USED: { tone: "done", label: "Sudah divalidasi" },
  EXPIRED: { tone: "idle", label: "Kedaluwarsa" },
  REVOKED: { tone: "idle", label: "Dicabut" },
};

export function TeacherInvites({
  classId,
  workId,
  invites,
  defaultSchool,
  canMail,
  disabled,
}: {
  classId: string;
  workId: string;
  invites: WorkReview["invites"];
  defaultSchool: string;
  canMail: boolean;
  disabled: boolean;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [sendEmail, setSendEmail] = useState(canMail);
  const [revoking, setRevoking] = useState<WorkReview["invites"][number] | null>(null);
  const create = useServerAction();
  const revoke = useServerAction();
  return (
    <div>
      {invites.length > 0 && (
        <ul className="mb-5 border-y border-line">
          {invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line py-2 first:border-0">
              <span className="min-w-0">
                <span className="font-semibold">{invite.teacherName}</span>
                {invite.school && `, ${invite.school}`}
                <span className="block text-sm text-ink-soft">
                  {invite.state === "ACTIVE" ? `Berlaku sampai ${formatWibShort(invite.expiresAt)}` : `Dibuat ${formatWibShort(invite.createdAt)}`}
                </span>
              </span>
              <span className="flex items-center gap-5">
                <Status tone={INVITE_STATE[invite.state].tone}>{INVITE_STATE[invite.state].label}</Status>
                {invite.state === "ACTIVE" && !disabled && (
                  <button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={() => setRevoking(invite)}>
                    Cabut<span className="sr-only"> undangan {invite.teacherName}</span>
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      <FormNote state={revoke.state} />
      {url && (
        <div className="mb-5 rounded-lg border border-emerald bg-surface p-4">
          <p className="font-semibold">Salin tautan ini sekarang</p>
          <p className="text-sm text-ink-soft">Tautan lengkap hanya ditampilkan sekali. Siapa pun yang memegangnya dapat mengisi validasi.</p>
          <p className="mt-2 mb-3 text-sm break-all">{url}</p>
          <CopyButton text={url}>Salin tautan undangan</CopyButton>
        </div>
      )}
      {!disabled && (
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const element = event.currentTarget;
            const form = new FormData(element);
            create.run(
              () =>
                createTeacherInvite(classId, {
                  workId,
                  teacherName: String(form.get("teacherName") ?? ""),
                  school: String(form.get("school") ?? ""),
                  email,
                  days: Number(form.get("days")),
                  sendEmail: canMail && sendEmail && email !== "",
                }),
              (result) => {
                setUrl(result.url ?? null);
                setEmail("");
                element.reset();
              },
            );
          }}
        >
          <label className="block text-sm font-semibold">
            Nama Guru Mitra
            <input name="teacherName" required minLength={2} maxLength={120} className="field mt-1 min-h-11 px-3 text-base font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            Sekolah
            <input
              name="school"
              maxLength={160}
              defaultValue={defaultSchool}
              className="field mt-1 min-h-11 px-3 text-base font-normal"
            />
          </label>
          <label className="block text-sm font-semibold">
            Email (boleh kosong)
            <input
              type="email"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="field mt-1 min-h-11 px-3 text-base font-normal"
            />
          </label>
          <label className="block text-sm font-semibold">
            Masa berlaku
            <select name="days" defaultValue="14" className="field mt-1 min-h-11 px-3 text-base font-normal">
              {[7, 14, 30, 60].map((days) => (
                <option key={days} value={days}>
                  {days} hari
                </option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-2">
            {canMail ? (
              <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={sendEmail}
                  onChange={(event) => setSendEmail(event.target.checked)}
                  className="size-5 accent-emerald"
                />
                Kirim tautannya lewat email
              </label>
            ) : (
              <p className="text-sm text-ink-soft">Email tidak aktif untuk kelas ini. Salin tautannya dan kirim lewat WhatsApp.</p>
            )}
            <button className="button-secondary mt-3 disabled:opacity-60" disabled={create.pending}>
              {create.pending ? "Membuat tautan" : "Buat tautan undangan"}
            </button>
            <FormNote state={create.state} />
          </div>
        </form>
      )}
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => !open && setRevoking(null)}
        title={`Cabut undangan ${revoking?.teacherName ?? ""}?`}
        confirmLabel="Cabut undangan"
        pending={revoke.pending}
        onConfirm={() => revoking && revoke.run(() => revokeTeacherInvite(classId, workId, revoking.id), () => {
            setRevoking(null);
            setUrl(null);
          })}
      >
        <p>Tautannya langsung tidak dapat dibuka. Anda dapat membuat undangan baru kapan saja.</p>
      </ConfirmDialog>
    </div>
  );
}

