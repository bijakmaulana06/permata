"use client";

import { useState } from "react";
import type { SkillView } from "@/server/student/portfolio";
import { score1, score2 } from "./format";
import { stageStatus } from "./stage-status";


/** Tiga sumber skor: warna, bentuk, dan posisi selalu sama di grafik, legenda, dan tabel. */
const SOURCES = [
  { key: "lecturer", name: "Dosen", color: "var(--color-emerald)", shape: "square" },
  { key: "peer", name: "Sejawat", color: "var(--color-sapphire)", shape: "diamond" },
  { key: "self", name: "Diri sendiri", color: "var(--color-ink-soft)", shape: "ring" },
] as const;
type Source = (typeof SOURCES)[number];

function Mark({ source, x, y }: { source: Source; x: number; y: number }) {
  const ring = { stroke: "var(--color-paper)", strokeWidth: 2 };
  if (source.shape === "square") return <rect x={x - 6} y={y - 6} width="12" height="12" rx="2" fill={source.color} {...ring} />;
  if (source.shape === "diamond") return <path d={`M${x} ${y - 8}l8 8-8 8-8-8z`} fill={source.color} {...ring} />;
  return <circle cx={x} cy={y} r="5.5" fill="var(--color-paper)" stroke={source.color} strokeWidth="2.5" />;
}

const H = 300;
const LEFT = 30;
const TOP = 22;
const BOTTOM = 258;
const y = (score: number) => BOTTOM - (score / 4) * (BOTTOM - TOP);

/** Angka pindah ke atas garis target bila keduanya akan bertumpuk. */
function labelY(score: number, target: number) {
  const natural = y(score) - 9;
  return y(target) < natural + 6 && y(target) > natural - 26 ? y(target) - 8 : natural;
}

/** Digambar ulang untuk ponsel, bukan diperkecil, supaya angka dan penanda tetap terbaca. */
function Plot({
  skill,
  width,
  focus,
  onFocus,
  className,
}: {
  skill: SkillView;
  width: number;
  focus: number | null;
  onFocus: (stage: number | null) => void;
  className: string;
}) {
  const band = (width - LEFT) / 4;
  return (
    <svg
      viewBox={`0 0 ${width} ${H}`}
      className={`w-full ${className}`}
      role="img"
      aria-label={`Perkembangan ${skill.name.toLowerCase()} tahap 1 sampai 4. Angka lengkap ada di tabel di bawah grafik.`}
      onPointerLeave={() => onFocus(null)}
    >
      {[0, 1, 2, 3, 4].map((tick) => (
        <g key={tick}>
          <path d={`M${LEFT} ${y(tick)}H${width}`} stroke={tick === 0 ? "var(--color-control)" : "var(--color-line)"} />
          <text x={LEFT - 10} y={y(tick) + 5} textAnchor="end" className="fill-ink-soft text-[15px] tabular-nums">
            {tick}
          </text>
        </g>
      ))}
      {skill.stages.map((stage, i) => {
        const left = LEFT + i * band;
        const bar = left + band * 0.27;
        const scored = stage.final !== null;
        const markAboveTarget = SOURCES.some(({ key }) => {
          const value = stage[key];
          return value !== null && value >= stage.target && value < stage.target + 0.6;
        });
        return (
          <g key={stage.number} onPointerEnter={() => onFocus(i)} onPointerDown={() => onFocus(i)}>
            <rect x={left} y={TOP - 14} width={band} height={BOTTOM - TOP + 14} fill={focus === i ? "var(--color-line)" : "transparent"} opacity="0.35" />
            {stage.final !== null && (
              <path
                d={`M${bar - 12} ${BOTTOM}V${y(stage.final) + 4}q0-4 4-4h16q4 0 4 4V${BOTTOM}z`}
                fill="var(--color-ink)"
                className="tumbuh-tegak"
              />
            )}
            <path d={`M${left} ${y(stage.target)}H${left + band}`} stroke="var(--color-ink-soft)" strokeWidth="1.5" strokeDasharray="6 4" />
            {stage.final !== null && (
              <text x={bar} y={labelY(stage.final, stage.target)} textAnchor="middle" className="fill-ink text-[17px] font-bold">
                {score2(stage.final)}
              </text>
            )}
            {SOURCES.map((source, n) => {
              const value = stage[source.key];
              return value === null ? null : <Mark key={source.key} source={source} x={left + band * (0.5 + n * 0.16)} y={y(value)} />;
            })}
            {!scored && (
              <text x={left + band / 2} y={y(stage.target) + (markAboveTarget ? 24 : -10)} textAnchor="middle" className="fill-ink-soft text-[15px]">
                target {score1(stage.target)}
              </text>
            )}
            <text x={left + band / 2} y={H - 14} textAnchor="middle" className="fill-ink text-[15px] font-semibold">
              Tahap {stage.number}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Batang = skor akhir. Penanda = asal skor. Garis putus = target tahap. */
export function SkillChart({ skill }: { skill: SkillView }) {
  const [focus, setFocus] = useState<number | null>(null);
  const active = focus === null ? null : skill.stages[focus];

  return (
    <figure>
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-3 rounded-t-[3px] bg-ink" /> Skor akhir
        </li>
        {SOURCES.map((source) => (
          <li key={source.key} className="flex items-center gap-2">
            <svg viewBox="0 0 18 18" className="size-4.5" aria-hidden="true">
              <Mark source={source} x={9} y={9} />
            </svg>
            {source.name}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <svg viewBox="0 0 24 4" className="h-1 w-6" aria-hidden="true">
            <path d="M0 2h24" stroke="var(--color-ink-soft)" strokeWidth="2" strokeDasharray="6 4" />
          </svg>
          Target
        </li>
      </ul>

      <div className="relative mt-3">
        <Plot skill={skill} width={640} focus={focus} onFocus={setFocus} className="max-sm:hidden" />
        <Plot skill={skill} width={370} focus={focus} onFocus={setFocus} className="sm:hidden" />
        {active && focus !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-40 rounded-lg sm:w-52 bg-ink p-3 text-sm text-paper"
            style={focus < 2 ? { left: `${6 + (focus + 1) * 23.5}%` } : { right: `${(4 - focus) * 23.5}%` }}
          >
            <p className="font-semibold">
              Tahap {active.number}: {stageStatus(active)}
            </p>
            <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 tabular-nums">
              {[["Skor akhir", active.final], ["Dosen", active.lecturer], ["Sejawat", active.peer], ["Diri sendiri", active.self], ["Target", active.target]].map(
                ([name, value]) => (
                  <div key={name} className="contents">
                    <dt className="text-paper/75">{name}</dt>
                    <dd className="text-right font-semibold">{score2(value as number | null)}</dd>
                  </div>
                ),
              )}
            </dl>
          </div>
        )}
      </div>

      <div className="mt-4 overflow-x-auto" tabIndex={0} role="group" aria-label="Tabel skor">
        <table className="w-full min-w-[30rem] text-left text-sm tabular-nums">
          <caption className="sr-only">Skor {skill.name.toLowerCase()} setiap tahap</caption>
          <thead>
            <tr className="border-b border-control">
              {["Tahap", "Dosen", "Sejawat", "Diri", "Akhir", "Target", "Keterangan"].map((name) => (
                <th key={name} scope="col" className="py-2 pr-3 font-semibold">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {skill.stages.map((stage) => (
              <tr key={stage.number} className="border-b border-line">
                <th scope="row" className="py-2.5 pr-3 font-semibold">
                  {stage.number}
                </th>
                <td className="pr-3">{score2(stage.lecturer)}</td>
                <td className="pr-3">{score2(stage.peer)}</td>
                <td className="pr-3">{score2(stage.self)}</td>
                <td className="pr-3 font-bold">{score2(stage.final)}</td>
                <td className="pr-3">{score2(stage.target)}</td>
                <td className={stage.metTarget === false ? "font-semibold text-amber" : stage.metTarget ? "text-emerald" : "text-ink-soft"}>
                  {stage.metTarget === null ? stageStatus(stage) : stage.metTarget ? "Mencapai target" : "Di bawah target"}
                  {stage.isFinalizedByLecturer && ", ditetapkan dosen"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figcaption className="mt-3 max-w-[64ch] text-sm text-ink-soft">
        Skor akhir memakai 60% skor dosen dan 40% rata-rata sejawat. Penilaian diri tidak masuk nilai. Nama rekan yang
        menilai tidak ditampilkan.
      </figcaption>
    </figure>
  );
}
