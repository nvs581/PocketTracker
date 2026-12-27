"use client";

import { useState } from "react";
import { formatCurrency } from "@/lib/format";

const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const BAR_HUE = "#2a78d6";
const CHART_HEIGHT = 140;
const BAR_WIDTH = 18;
const GAP = 10;

export default function MonthlyDepositsChart({ monthTotals }: { monthTotals: number[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const max = Math.max(1, ...monthTotals);
  const width = monthTotals.length * (BAR_WIDTH + GAP);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-4">Monthly Deposits</h3>
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${CHART_HEIGHT + 24}`}
          width={width}
          height={CHART_HEIGHT + 24}
          role="img"
          aria-label="Monthly deposits bar chart"
        >
          <line
            x1={0}
            y1={CHART_HEIGHT}
            x2={width}
            y2={CHART_HEIGHT}
            className="stroke-slate-200 dark:stroke-slate-700"
            strokeWidth={1}
          />
          {monthTotals.map((amount, i) => {
            const barHeight = Math.max(2, (amount / max) * (CHART_HEIGHT - 8));
            const x = i * (BAR_WIDTH + GAP) + GAP / 2;
            const y = CHART_HEIGHT - barHeight;
            const isHovered = hovered === i;
            return (
              <g key={i}>
                <rect
                  x={x}
                  y={y}
                  width={BAR_WIDTH}
                  height={barHeight}
                  rx={4}
                  fill={BAR_HUE}
                  opacity={isHovered ? 1 : 0.85}
                  onMouseEnter={() => setHovered(i)}
                  onMouseLeave={() => setHovered(null)}
                  className="cursor-pointer transition-opacity"
                />
                {isHovered && (
                  <text
                    x={x + BAR_WIDTH / 2}
                    y={y - 6}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-200"
                    fontSize={10}
                    fontWeight={600}
                  >
                    {formatCurrency(amount)}
                  </text>
                )}
                <text
                  x={x + BAR_WIDTH / 2}
                  y={CHART_HEIGHT + 16}
                  textAnchor="middle"
                  className="fill-slate-400 dark:fill-slate-500"
                  fontSize={10}
                >
                  {MONTH_ABBR[i]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
