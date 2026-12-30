"use client";

import { useState } from "react";
import { formTeams, moveStudent, pairReviews, saveTeam } from "@/app/dosen/actions";
import { FormNote } from "@/components/lms/form-note";
import type { getTeamBoard } from "@/server/lecturer/teams";
import { ActionButton, ConfirmDialog, useServerAction } from "./client";

type Board = Awaited<ReturnType<typeof getTeamBoard>>;
type Team = Board["teams"][number];

export function FormTeams({
  classId,
  studentCount,
  unassigned,
  teamCount,
}: {
  classId: string;
  studentCount: number;
  unassigned: number;
  teamCount: number;
}) {
  const [count, setCount] = useState(Math.max(1, teamCount || Math.ceil(studentCount / 4)));
  const [asking, setAsking] = useState(false);
  const { state, pending, run } = useServerAction();
  const small = Math.floor(studentCount / count);
  const large = Math.ceil(studentCount / count);
  const submit = (mode: "UNASSIGNED" | "ALL") => run(() => formTeams(classId, { teamCount: count, mode }), () => setAsking(false));
  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="block text-sm font-semibold">
          Jumlah tim
          <input
            type="number"
            min={1}
            max={Math.min(40, Math.max(1, studentCount))}
            value={count}
            onChange={(event) =>
              setCount(Math.min(40, Math.max(1, studentCount), Math.max(1, Math.round(Number(event.target.value)) || 1)))
            }
            className="field mt-1 block w-24 text-base font-normal tabular-nums"
          />
        </label>
        {unassigned > 0 && (
          <button type="button" className="button-primary disabled:opacity-60" disabled={pending} onClick={() => submit("UNASSIGNED")}>
            Tempatkan {unassigned} mahasiswa
          </button>
        )}
        {unassigned < studentCount && (
          <button type="button" className="button-secondary disabled:opacity-60" disabled={pending} onClick={() => setAsking(true)}>
            Acak ulang semua
          </button>
        )}
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        Setiap tim berisi {small === large ? small : `${small} sampai ${large}`} mahasiswa.
      </p>
      <FormNote state={state} />
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title="Acak ulang semua tim?"
        confirmLabel="Acak ulang"
        pending={pending}
        onConfirm={() => submit("ALL")}
      >
        <p>
          Mahasiswa dibagi acak dan merata ke {count} tim. Produk dan status tahap tetap melekat pada tim, sedangkan skor 4C tetap
          milik mahasiswa.
        </p>
      </ConfirmDialog>
    </div>
  );
}

export function TeamGrid({
  classId,
  teams,
  unassigned,
  disabled,
}: {
  classId: string;
  teams: readonly Team[];
  unassigned: Board["unassigned"];
  disabled: boolean;
}) {
  const [moving, setMoving] = useState<{ id: string; name: string; teamId: string | null } | null>(null);
  const [target, setTarget] = useState("");
  const [note, setNote] = useState("");
  const { state, pending, run } = useServerAction();
  const memberRow = (student: { id: string; name: string }, team: Team | null, info: string | null) => (
    <li key={student.id} className="flex min-h-11 items-center justify-between gap-3">
      <span className="min-w-0">
        {student.name}
        {info && <span className="text-sm text-ink-soft"> {info}</span>}
      </span>
      {!disabled && teams.length > 0 && (
        <button
          type="button"
          className="min-h-11 text-sm font-semibold underline underline-offset-4"
          onClick={() => {
            setMoving({ ...student, teamId: team?.id ?? null });
            setTarget("");
            setNote("");
          }}
        >
          {team ? "Pindahkan" : "Tempatkan"}
          <span className="sr-only"> {student.name}</span>
        </button>
      )}
    </li>
  );
  return (
    <div>
      <FormNote state={moving ? {} : state} />
      {unassigned.length > 0 && (
        <div className="mb-8 border-l-4 border-amber bg-surface px-5 py-4">
          <h3 className="font-bold">{unassigned.length} mahasiswa belum memiliki tim</h3>
          <ul className="mt-1 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">{unassigned.map((student) => memberRow(student, null, null))}</ul>
        </div>
      )}
      <ul className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {teams.map((team) => (
          <li key={team.id} className="border-t-2 border-ink pt-3">
            <h3 className="text-lg font-bold tracking-tight">{team.name}</h3>
            <p className="text-sm text-ink-soft">{team.productTitle ?? "Judul produk belum diisi"}</p>
            {team.members.length === 0 ? (
              <p className="mt-2 text-ink-soft">Tim ini kosong.</p>
            ) : (
              <ul className="mt-1">
                {team.members.map((member) =>
                  memberRow(member, team, [member.id === team.leaderId && !/^ketua/i.test(member.duty ?? "") && "ketua", member.duty].filter(Boolean).join(", ") || null),
                )}
              </ul>
            )}
            {!disabled && <TeamDetails key={`${team.name}-${team.leaderId}`} classId={classId} team={team} />}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={moving !== null}
        onOpenChange={(open) => !open && setMoving(null)}
        title={moving?.teamId ? `Pindahkan ${moving.name}` : `Tempatkan ${moving?.name ?? ""}`}
        confirmLabel={moving?.teamId ? "Pindahkan" : "Tempatkan"}
        pending={pending}
        disabled={target === "" || note.trim().length < 3}
        onConfirm={() =>
          moving &&
          run(
            () => moveStudent(classId, { studentId: moving.id, toTeamId: target === "KELUAR" ? null : target, note }),
            () => setMoving(null),
          )
        }
      >
        <p>Skor 4C pribadi ikut dengan mahasiswa. Produk dan riwayat kerja tetap di tim lama.</p>
        <label className="block text-sm font-semibold text-ink">
          Tim tujuan
          <select value={target} onChange={(event) => setTarget(event.target.value)} className="field mt-1 text-base font-normal">
            <option value="">Pilih tim</option>
            {teams
              .filter((team) => team.id !== moving?.teamId)
              .map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name} ({team.members.length} anggota)
                </option>
              ))}
            {moving?.teamId && <option value="KELUAR">Keluarkan dari tim</option>}
          </select>
        </label>
        <label className="block text-sm font-semibold text-ink">
          Alasan
          <input value={note} maxLength={400} onChange={(event) => setNote(event.target.value)} className="field mt-1 text-base font-normal" />
          <span className="mt-1 block font-normal text-ink-soft">Sedikitnya tiga huruf, disimpan di riwayat tim.</span>
        </label>
        <FormNote state={state} />
      </ConfirmDialog>
    </div>
  );
}

function TeamDetails({ classId, team }: { classId: string; team: Team }) {
  const [name, setName] = useState(team.name);
  const [leaderId, setLeaderId] = useState(team.leaderId ?? "");
  const { state, pending, run } = useServerAction();
  return (
    <details>
      <summary className="min-h-11 cursor-pointer py-2.5 text-sm font-semibold">Ubah nama dan ketua</summary>
      <form
        className="space-y-3 pb-2"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => saveTeam(classId, { teamId: team.id, name, leaderId: leaderId || null }));
        }}
      >
        <label className="block text-sm font-semibold">
          Nama tim
          <input
            value={name}
            required
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            className="field mt-1 min-h-11 px-3 text-base font-normal"
          />
        </label>
        <label className="block text-sm font-semibold">
          Ketua
          <select
            value={leaderId}
            onChange={(event) => setLeaderId(event.target.value)}
            className="field mt-1 min-h-11 px-3 text-base font-normal"
          >
            <option value="">Belum ditentukan</option>
            {team.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <button className="button-secondary disabled:opacity-60" disabled={pending}>
          Simpan tim
        </button>
        <FormNote state={state} />
      </form>
    </details>
  );
}

export function ReviewPairs({
  classId,
  stages,
  canPair,
}: {
  classId: string;
  stages: Board["stages"];
  canPair: boolean;
}) {
  return (
    <div className="border-y border-line">
      {stages.map((stage) => {
        const reviews = stage.pairs.reduce((sum, pair) => sum + pair.reviews.length, 0);
        return (
          <div key={stage.id} className="border-t border-line py-3 first:border-0">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
              <h3 className="font-semibold">
                Tahap {stage.number}, {stage.name}{" "}
                <span className="font-normal text-ink-soft">
                  {stage.pairs.length === 0 ? "belum dipasangkan" : `${reviews} telaah masuk`}
                </span>
              </h3>
              {canPair && stage.pairs.length === 0 && (
                <ActionButton action={() => pairReviews(classId, stage.id)}>
                  Pasangkan tim<span className="sr-only"> untuk tahap {stage.number}</span>
                </ActionButton>
              )}
            </div>
            {stage.pairs.length > 0 && (
              <ul className="mt-2 grid gap-x-10 sm:grid-cols-2">
                {stage.pairs.map((pair) => (
                  <li key={pair.id} className="py-1">
                    {pair.reviews.length === 0 ? (
                      <p>
                        {pair.reviewer} menelaah {pair.target} <span className="text-sm text-ink-soft">belum mengirim</span>
                      </p>
                    ) : (
                      <details>
                        <summary className="min-h-11 cursor-pointer py-2">
                          {pair.reviewer} menelaah {pair.target}{" "}
                          <span className="text-sm text-ink-soft">{pair.reviews.length} telaah</span>
                        </summary>
                        {pair.reviews.map((review) => (
                          <div key={review.id} className="border-l-2 border-line py-1 pl-4">
                            <p className="font-semibold">{review.author}</p>
                            <p>{review.praise}</p>
                            <p className="text-ink-soft">Saran: {review.suggestion}</p>
                          </div>
                        ))}
                      </details>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
