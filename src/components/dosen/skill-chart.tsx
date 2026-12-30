"use client";

import { useState, type PointerEvent } from "react";
import { CLASS_MASTERY_PERCENT, type ClassMastery } from "@/lib/pedagogy-rules";
import { formatNumber } from "@/server/lecturer/format";
import { TableWrap, TD, TH } from "./ui";

/** Tangga berurutan yang sudah diperiksa kontras dan jarak antarwarnanya pada latar putih. */
const LEVEL_COLOR = ["#7fb8a6", "#3f9079", "#0f6e56", "#063b2e"];

export interface SkillDistribution {
  key: string;
  name: string;
  levels: readonly number[];
  unscored: number;
  mastery: ClassMastery;
}

export function SkillChart({
  rows,
  levelNames,
  target,
}: {
  rows: readonly SkillDistribution[];
  levelNames: readonly string[];
  target: string;
}) {
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const hover = (text: string) => ({
    onPointerMove: (event: PointerEvent<SVGElement>) => {
      const box = event.currentTarget.closest("figure")!.getBoundingClientRect();
      setTip({
        x: Math.min(Math.max(event.clientX - box.left, 110), box.width - 110),
        y: event.clientY - box.top,
        text,
      });
    },
    onPointerLeave: () => setTip(null),
  });
  return (
    <figure className="relative">
      <div className="border-y border-line bg-surface px-4 py-2 sm:px-6">
        <div aria-hidden className="hidden grid-cols-[9rem_1fr_1.3fr] gap-x-8 pt-3 text-sm font-semibold text-ink-soft lg:grid">
          <span />
          <span>Mahasiswa yang memenuhi target {target}</span>
          <span>Sebaran skor akhir</span>
        </div>
        <ul>
          {rows.map((row) => {
            const { total, met, percent, achieved } = row.mastery;
            return (
              <li
                key={row.key}
                className="grid gap-x-8 gap-y-2 border-t border-line py-4 first:border-0 lg:grid-cols-[9rem_1fr_1.3fr] lg:items-center"
              >
                <p className="font-semibold">{row.name}</p>
                <div>
                  <svg
                    role="img"
                    aria-label={`${row.name}: ${met} dari ${total} mahasiswa memenuhi target, ${formatNumber(percent)}%. Batas kelas ${CLASS_MASTERY_PERCENT}%.`}
                    className="block h-7 w-full overflow-visible"
                  >
                    <rect y="4" width="100%" height="20" rx="4" fill="var(--color-line)" opacity=".55" />
                    <rect className="tumbuh" y="4" width={`${percent}%`} height="20" rx="4" fill="#0f6e56" {...hover(`${met} dari ${total} memenuhi target`)} />
                    <line
                      x1={`${CLASS_MASTERY_PERCENT}%`}
                      x2={`${CLASS_MASTERY_PERCENT}%`}
                      y1="0"
                      y2="28"
                      stroke={percent > CLASS_MASTERY_PERCENT ? "#fff" : "var(--color-ink-soft)"}
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                    />
                  </svg>
                  <p className="mt-1 text-sm">
                    <strong className="tabular-nums">{formatNumber(percent)}%</strong>{" "}
                    <span className="text-ink-soft">
                      {achieved
                        ? `sudah mencapai batas ${CLASS_MASTERY_PERCENT}%`
                        : `perlu ${row.mastery.required - met} mahasiswa lagi`}
                    </span>
                  </p>
                </div>
                <div>
                  <svg role="img" aria-label={`Sebaran ${row.name}, angka lengkap ada di tabel.`} className="block h-7 w-full">
                    <rect
                      y="4"
                      width="100%"
                      height="20"
                      rx="4"
                      fill="var(--color-line)"
                      opacity=".55"
                      {...hover(`${row.unscored} belum memiliki skor akhir`)}
                    />
                    {row.levels.map((count, i) => {
                      if (count === 0 || total === 0) return null;
                      const before = row.levels.slice(0, i).reduce((sum, value) => sum + value, 0);
                      return (
                        <rect
                          key={levelNames[i]}
                          x={`${(before / total) * 100}%`}
                          y="4"
                          width={`${(count / total) * 100}%`}
                          height="20"
                          rx="3"
                          fill={LEVEL_COLOR[i]}
                          stroke="var(--color-surface)"
                          strokeWidth="2"
                          {...hover(`Skor ${i + 1}, ${levelNames[i]}: ${count} mahasiswa`)}
                        />
                      );
                    })}
                  </svg>
                  <p className="mt-1 text-sm text-ink-soft tabular-nums">
                    {total - row.unscored} sudah berskor{row.unscored > 0 && `, ${row.unscored} belum`}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
        <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line py-3 text-sm">
          {levelNames.map((name, i) => (
            <li key={name} className="flex items-center gap-2">
              <span aria-hidden className="size-3 rounded-sm" style={{ background: LEVEL_COLOR[i] }} />
              {i + 1} {name}
            </li>
          ))}
          <li className="flex items-center gap-2">
            <span aria-hidden className="size-3 rounded-sm bg-line" />
            Belum berskor
          </li>
          <li className="flex items-center gap-2">
            <svg aria-hidden className="h-3 w-3">
              <line x1="6" x2="6" y1="0" y2="12" stroke="var(--color-ink-soft)" strokeWidth="1.5" strokeDasharray="4 3" />
            </svg>
            Batas ketuntasan kelas {CLASS_MASTERY_PERCENT}%
          </li>
        </ul>
      </div>
      {tip && (
        <span
          aria-hidden
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md bg-ink px-3 py-1.5 text-sm font-medium whitespace-nowrap text-white"
          style={{ left: tip.x, top: tip.y - 10 }}
        >
          {tip.text}
        </span>
      )}
      <details className="mt-2">
        <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Lihat sebagai tabel</summary>
        <TableWrap label="Sebaran skor akhir">
          <table className="w-full min-w-xl tabular-nums">
            <thead>
              <tr>
                {["Keterampilan", ...levelNames.map((name, i) => `${i + 1} ${name}`), "Belum berskor", "Memenuhi target"].map((label) => (
                  <th key={label} scope="col" className={TH}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <th scope="row" className={`${TD} text-left font-semibold`}>
                    {row.name}
                  </th>
                  {row.levels.map((count, i) => (
                    <td key={i} className={TD}>
                      {count}
                    </td>
                  ))}
                  <td className={TD}>{row.unscored}</td>
                  <td className={TD}>
                    {row.mastery.met} dari {row.mastery.total} ({formatNumber(row.mastery.percent)}%)
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      </details>
    </figure>
  );
}
