"use client";

import { useMemo, useState } from "react";
import { consolidateLoans } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/format";
import type { ActiveLoanDetail } from "@/lib/queries";

export default function ConsolidationModal({
  selected,
  selectedIds,
  onClose,
}: {
  selected: ActiveLoanDetail[];
  selectedIds: number[];
  onClose: () => void;
}) {
  const uniqueRates = useMemo(
    () => Array.from(new Set(selected.map((l) => l.interestRate))).sort((a, b) => a - b),
    [selected]
  );
  const [rate, setRate] = useState<number>(uniqueRates[0] ?? 0);

  const principal = selected.reduce((sum, l) => sum + l.principal, 0);
  const remainingBalance = selected.reduce((sum, l) => sum + l.remainingBalance, 0);
  const interestEarned = selected.reduce((sum, l) => sum + l.interestEarned, 0);
  const monthlyInterest = remainingBalance * (rate / 100);
  const earliestDate = selected.reduce(
    (earliest, l) => (l.createdAt < earliest ? l.createdAt : earliest),
    selected[0]?.createdAt ?? new Date()
  );
  const fromBalance = selected.some((l) => l.fromBalance);
  const middlemen = new Set(selected.map((l) => l.middleman ?? null));
  const commonMiddleman = middlemen.size === 1 ? selected[0]?.middleman : null;
  const lastPayment = selected
    .map((l) => l.lastPayment)
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-1">Consolidate Loans</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
          Combine {selected.length} loans into one.
        </p>

        <div className="rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 p-3 mb-4 space-y-1.5 max-h-40 overflow-y-auto">
          {selected.map((loan) => (
            <div key={loan.id} className="text-sm text-slate-600 dark:text-slate-300 flex justify-between">
              <span className="font-medium text-slate-800 dark:text-slate-100">{loan.name}</span>
              <span>
                {formatCurrency(loan.principal)} principal · {loan.interestRate}% ·{" "}
                {formatCurrency(loan.remainingBalance)} balance
              </span>
            </div>
          ))}
        </div>

        <form
          id="consolidate-form"
          action={consolidateLoans.bind(null, selectedIds)}
          onSubmit={onClose}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Consolidated Name
            </label>
            <input
              type="text"
              name="name"
              required
              defaultValue={selected[0]?.name ?? ""}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Interest Rate
            </label>
            <div className="flex flex-wrap gap-2">
              {uniqueRates.map((r) => (
                <label
                  key={r}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition-colors ${
                    r === rate
                      ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300"
                      : "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="interestRate"
                    value={r}
                    checked={r === rate}
                    onChange={() => setRate(r)}
                    className="sr-only"
                  />
                  {r > 0 ? `${r}%` : "No interest"}
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-100 dark:border-indigo-900/50 p-4 grid grid-cols-2 gap-3 text-sm">
            <PreviewField label="Principal" value={formatCurrency(principal)} />
            <PreviewField label="Balance" value={formatCurrency(remainingBalance)} />
            <PreviewField label="Interest Earned" value={formatCurrency(interestEarned)} />
            <PreviewField
              label="Mo. Interest"
              value={rate > 0 ? formatCurrency(monthlyInterest) : "—"}
            />
            <PreviewField label="Date" value={formatDate(earliestDate)} />
            <PreviewField label="From Balance" value={fromBalance ? "Yes" : "No"} />
            <PreviewField label="Middleman" value={commonMiddleman ?? "—"} />
            <PreviewField
              label="Last Payment"
              value={lastPayment ? `${formatCurrency(lastPayment.amount)} · ${formatDate(lastPayment.date)}` : "—"}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="consolidate-form"
              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
            >
              Consolidate {selected.length} Loans
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PreviewField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-xs text-indigo-500 dark:text-indigo-400">{label}</span>
      <span className="font-semibold text-slate-800 dark:text-slate-100">{value}</span>
    </div>
  );
}
