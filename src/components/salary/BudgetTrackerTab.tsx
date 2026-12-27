"use client";

import { useTransition } from "react";
import { StatCard } from "@/components/StatCard";
import DonutChart from "@/components/DonutChart";
import { formatCurrency } from "@/lib/format";
import { colorFromId } from "@/lib/color";
import { createIncomeSource } from "@/lib/actions";
import Spinner from "@/components/Spinner";
import IncomeSourceCard from "./IncomeSourceCard";
import type { IncomeSourceWithRelations } from "@/lib/queries";

export default function BudgetTrackerTab({ sources }: { sources: IncomeSourceWithRelations[] }) {
  const [pending, startTransition] = useTransition();

  const sourceTotals = sources.map((s) => ({
    id: s.id,
    name: s.name,
    color: colorFromId(s.id),
    total: s.splits.reduce((sum, sp) => sum + sp.amount, 0),
  }));
  const totalIncome = sourceTotals.reduce((sum, s) => sum + s.total, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          <StatCard label="Total Monthly Income" value={formatCurrency(totalIncome)} accent="indigo" />
          <StatCard label="Income Sources" value={String(sources.length)} accent="emerald" />
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => startTransition(async () => createIncomeSource())}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          {pending ? <Spinner className="h-4 w-4" /> : <span className="text-base leading-none">+</span>}
          {pending ? "Adding…" : "Add Income Source"}
        </button>
      </div>

      {sources.length > 0 && <DonutChart title="Per Source Share" slices={sourceTotals} totalLabel="Total Income" />}

      {sources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400">
          No income sources yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {sources.map((s) => (
            <IncomeSourceCard key={s.id} source={s} />
          ))}
        </div>
      )}
    </div>
  );
}
