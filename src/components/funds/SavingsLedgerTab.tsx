"use client";

import { useMemo, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { formatCurrency } from "@/lib/format";
import AddFundModal from "./AddFundModal";
import FundCard from "./FundCard";
import MonthlyDepositsChart from "./MonthlyDepositsChart";
import FundsDonutChart from "./FundsDonutChart";
import type { SavingsFundWithRelations } from "@/lib/queries";

export default function SavingsLedgerTab({ funds }: { funds: SavingsFundWithRelations[] }) {
  const [year, setYear] = useState(() => new Date().getFullYear());

  const totalGoal = funds.reduce((sum, f) => sum + f.goal, 0);
  const totalSaved = funds.reduce(
    (sum, f) => sum + f.entries.reduce((s, e) => s + e.amount, 0),
    0
  );
  const progressPct = totalGoal > 0 ? Math.min(100, (totalSaved / totalGoal) * 100) : 0;

  const monthTotals = useMemo(() => {
    const totals = new Array(12).fill(0) as number[];
    for (const fund of funds) {
      for (const e of fund.entries) {
        if (e.year === year) totals[e.month - 1] += e.amount;
      }
    }
    return totals;
  }, [funds, year]);

  const donutSlices = funds.map((f) => ({
    id: f.id,
    name: f.name,
    color: f.color,
    total: f.entries.reduce((s, e) => s + e.amount, 0),
  }));

  const activeYears = useMemo(() => {
    const years = new Set<number>();
    for (const fund of funds) {
      for (const e of fund.entries) years.add(e.year);
      for (const w of fund.withdrawals) years.add(new Date(w.date).getFullYear());
    }
    return years;
  }, [funds]);

  const yearOptions = useMemo(() => {
    const known = [...activeYears, new Date().getFullYear(), year];
    const minYear = Math.min(...known) - 2;
    const maxYear = Math.max(...known) + 2;
    const options: number[] = [];
    for (let y = minYear; y <= maxYear; y++) options.push(y);
    return options;
  }, [activeYears, year]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Previous year"
          >
            ‹
          </button>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            aria-label="Select year"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 text-center focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {activeYears.has(y) ? `● ${y}` : y}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            className="h-8 w-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Next year"
          >
            ›
          </button>
        </div>
        <AddFundModal />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Goal" value={formatCurrency(totalGoal)} accent="indigo" />
        <StatCard label="Total Saved" value={formatCurrency(totalSaved)} accent="emerald" />
        <StatCard label="Progress" value={`${progressPct.toFixed(1)}%`} accent="violet" />
      </div>

      {funds.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <MonthlyDepositsChart monthTotals={monthTotals} />
          <FundsDonutChart slices={donutSlices} />
        </div>
      )}

      {funds.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400">
          No savings funds yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {funds.map((fund) => (
            <FundCard key={fund.id} fund={fund} year={year} />
          ))}
        </div>
      )}
    </div>
  );
}
