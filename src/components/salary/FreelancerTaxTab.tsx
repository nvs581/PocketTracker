"use client";

import { useMemo, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { formatCurrency } from "@/lib/format";
import {
  computeEightPercentTax,
  computeGraduatedTax,
  computeYearPenalties,
} from "@/lib/freelancer-tax";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

const CURRENT_YEAR = new Date().getFullYear();

export default function FreelancerTaxTab() {
  const [annualGross, setAnnualGross] = useState(600_000);
  const [taxMethod, setTaxMethod] = useState<"8_percent" | "graduated">("8_percent");
  const [startYear, setStartYear] = useState(CURRENT_YEAR - 1);
  const [endYear, setEndYear] = useState(CURRENT_YEAR);
  const [filedYears, setFiledYears] = useState<Set<number>>(new Set());
  const [showInfo, setShowInfo] = useState(false);

  const taxDue = taxMethod === "8_percent" ? computeEightPercentTax(annualGross) : computeGraduatedTax(annualGross);

  const years = useMemo(() => {
    const list: number[] = [];
    for (let y = startYear; y <= endYear; y++) list.push(y);
    return list;
  }, [startYear, endYear]);

  const breakdown = useMemo(() => {
    const asOf = new Date();
    return years.map((year) => {
      const dueDate = new Date(year + 1, 3, 15); // BIR annual ITR deadline: Apr 15 of the following year
      const filed = filedYears.has(year);
      const penalties = computeYearPenalties(taxDue, dueDate, asOf, filed);
      return { year, dueDate, filed, taxDue, ...penalties };
    });
  }, [years, taxDue, filedYears]);

  const totals = breakdown.reduce(
    (acc, b) => ({
      taxDue: acc.taxDue + b.taxDue,
      penalties: acc.penalties + b.surcharge + b.interest + b.compromise,
      totalDue: acc.totalDue + b.totalDue,
    }),
    { taxDue: 0, penalties: 0, totalDue: 0 }
  );

  function toggleFiled(year: number) {
    setFiledYears((prev) => {
      const next = new Set(prev);
      if (next.has(year)) next.delete(year);
      else next.add(year);
      return next;
    });
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Annual Gross Income</label>
            <input
              type="number"
              value={annualGross}
              onChange={(e) => setAnnualGross(parseFloat(e.target.value) || 0)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Tax Method</label>
            <div className="flex gap-2">
              {(
                [
                  ["8_percent", "8% Optional"],
                  ["graduated", "Graduated"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTaxMethod(v)}
                  className={`flex-1 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    taxMethod === v
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className={labelClass}>From Year</label>
            <input
              type="number"
              value={startYear}
              onChange={(e) => setStartYear(parseInt(e.target.value, 10) || CURRENT_YEAR)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>To Year</label>
            <input
              type="number"
              value={endYear}
              onChange={(e) => setEndYear(parseInt(e.target.value, 10) || CURRENT_YEAR)}
              className={inputClass}
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowInfo((v) => !v)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          {showInfo ? "Hide" : "How"} penalties are computed
        </button>
        {showInfo && (
          <div className="rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
            <p>Estimates only, based on commonly published BIR schedules — not tax advice.</p>
            <p>Surcharge: 25% of tax due for late filing.</p>
            <p>Interest: 12% per annum, prorated by days late from Apr 15 of the following year.</p>
            <p>Compromise penalty: tiered by tax due amount (₱1,000–₱50,000).</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Tax Due" value={formatCurrency(totals.taxDue)} accent="indigo" />
        <StatCard label="Total Penalties" value={formatCurrency(totals.penalties)} accent="rose" />
        <StatCard label="Total Payable" value={formatCurrency(totals.totalDue)} accent="amber" />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="px-3 py-3">Year</th>
              <th className="px-3 py-3 text-right">Tax Due</th>
              <th className="px-3 py-3 text-right">Days Late</th>
              <th className="px-3 py-3 text-right">Surcharge</th>
              <th className="px-3 py-3 text-right">Interest</th>
              <th className="px-3 py-3 text-right">Compromise</th>
              <th className="px-3 py-3 text-right">Total Due</th>
              <th className="px-3 py-3 text-center">Filed</th>
            </tr>
          </thead>
          <tbody>
            {breakdown.map((b) => (
              <tr key={b.year} className="border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                <td className="px-3 py-3 font-medium text-slate-900 dark:text-white">{b.year}</td>
                <td className="px-3 py-3 text-right">{formatCurrency(b.taxDue)}</td>
                <td className="px-3 py-3 text-right text-slate-500 dark:text-slate-400">{b.daysLate}</td>
                <td className="px-3 py-3 text-right">{formatCurrency(b.surcharge)}</td>
                <td className="px-3 py-3 text-right">{formatCurrency(b.interest)}</td>
                <td className="px-3 py-3 text-right">{formatCurrency(b.compromise)}</td>
                <td className="px-3 py-3 text-right font-semibold">{formatCurrency(b.totalDue)}</td>
                <td className="px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={b.filed}
                    onChange={() => toggleFiled(b.year)}
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
