"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/format";

type Slice = { id: number; name: string; color: string; total: number };

const SIZE = 160;
const STROKE = 26;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export default function DonutChart({
  title,
  slices,
  totalLabel = "Total",
  emptyLabel = "Nothing recorded yet.",
}: {
  title: string;
  slices: Slice[];
  totalLabel?: string;
  emptyLabel?: string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const total = slices.reduce((sum, s) => sum + s.total, 0);

  const filtered = slices.filter((s) => s.total > 0);
  const dashes = filtered.map((s) => (total > 0 ? (s.total / total) * CIRCUMFERENCE : 0));
  const segments = filtered.map((s, i) => ({
    ...s,
    fraction: total > 0 ? s.total / total : 0,
    dash: dashes[i],
    offset: dashes.slice(0, i).reduce((a, b) => a + b, 0),
  }));

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-4">{title}</h3>
      {total === 0 ? (
        <p className="text-sm text-slate-400">{emptyLabel}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-6">
          <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={title}>
            <g transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}>
              <circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                strokeWidth={STROKE}
                className="stroke-slate-100 dark:stroke-slate-700"
              />
              {segments.map((s) => (
                <circle
                  key={s.id}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={RADIUS}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={hovered === s.id ? STROKE + 4 : STROKE}
                  strokeDasharray={`${s.dash} ${CIRCUMFERENCE - s.dash}`}
                  strokeDashoffset={-s.offset}
                  strokeLinecap="butt"
                  opacity={hovered === null || hovered === s.id ? 1 : 0.45}
                  onMouseEnter={() => setHovered(s.id)}
                  onMouseLeave={() => setHovered(null)}
                  className="cursor-pointer transition-all"
                  style={{ transformOrigin: "center" }}
                />
              ))}
            </g>
            <text
              x={SIZE / 2}
              y={SIZE / 2 - 4}
              textAnchor="middle"
              className="fill-slate-900 dark:fill-white"
              fontSize={14}
              fontWeight={700}
            >
              {hovered !== null
                ? `${Math.round((segments.find((s) => s.id === hovered)?.fraction ?? 0) * 100)}%`
                : formatCurrency(total).replace(".00", "")}
            </text>
            <text
              x={SIZE / 2}
              y={SIZE / 2 + 14}
              textAnchor="middle"
              className="fill-slate-400 dark:fill-slate-500"
              fontSize={10}
            >
              {hovered !== null ? segments.find((s) => s.id === hovered)?.name : totalLabel}
            </text>
          </svg>

          <ul className="flex-1 min-w-[140px] space-y-1.5">
            {segments.map((s) => (
              <li
                key={s.id}
                onMouseEnter={() => setHovered(s.id)}
                onMouseLeave={() => setHovered(null)}
                className="flex items-center gap-2 text-sm cursor-default"
              >
                <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                <span className="text-slate-600 dark:text-slate-300 truncate">{s.name}</span>
                <span className="ml-auto font-medium text-slate-900 dark:text-white whitespace-nowrap">
                  {formatCurrency(s.total)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
