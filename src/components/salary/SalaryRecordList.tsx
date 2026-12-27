"use client";

import { useState } from "react";
import { formatCurrency, formatDate } from "@/lib/format";
import SalaryAllocationModal from "./SalaryAllocationModal";
import type { SalaryRecordWithAllocations } from "@/lib/queries";

type LoanOption = { id: number; name: string; remainingBalance: number };

export default function SalaryRecordList({
  records,
  loans,
}: {
  records: SalaryRecordWithAllocations[];
  loans: LoanOption[];
}) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = records.find((r) => r.id === selectedId) ?? null;

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400">
        No salary records yet.
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {records.map((r) => {
          const allocated = r.allocations.reduce((sum, a) => sum + a.amount, 0);
          const remaining = r.amount - allocated;
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => setSelectedId(r.id)}
              className="text-left rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 hover:border-indigo-300 dark:hover:border-indigo-700 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {formatCurrency(r.amount)}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(r.month)}</p>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    r.salaryType === "employed"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                      : "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
                  }`}
                >
                  {r.salaryType === "employed" ? "PH Employer" : "Freelance"}
                </span>
              </div>
              <div className="mt-3 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>{r.allocations.length} allocation{r.allocations.length === 1 ? "" : "s"}</span>
                <span>{formatCurrency(allocated)} allocated</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-xs">
                <span className="text-slate-400">Remaining</span>
                <span
                  className={`font-semibold ${
                    remaining < 0
                      ? "text-rose-600 dark:text-rose-400"
                      : remaining === 0
                        ? "text-slate-400"
                        : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {formatCurrency(remaining)}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <SalaryAllocationModal record={selected} loans={loans} onClose={() => setSelectedId(null)} />
      )}
    </>
  );
}
