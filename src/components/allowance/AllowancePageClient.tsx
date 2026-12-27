"use client";

import { useState } from "react";
import { formatCurrency, formatMonth, formatDate } from "@/lib/format";
import { deleteAllowanceExpense } from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import AddAllowanceExpenseModal from "./AddAllowanceExpenseModal";
import type { AllowanceMonthRow } from "@/lib/queries";

export default function AllowancePageClient({ months }: { months: AllowanceMonthRow[] }) {
  const [addingFor, setAddingFor] = useState<{ year: number; month: number; pool: number; spent: number } | null>(
    null
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Allowance Expense Tracker</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Where your monthly allowance actually goes.
        </p>
      </div>

      {months.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400">
          No allowance set aside yet. Add a salary allocation with category &quot;Allowance&quot; to get started.
        </div>
      ) : (
        <div className="space-y-4">
          {months.map((m) => {
            const monthDate = new Date(Date.UTC(m.year, m.month - 1, 1));
            const isOver = m.remaining < 0;
            return (
              <div
                key={`${m.year}-${m.month}`}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{formatMonth(monthDate)}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Pool {formatCurrency(m.pool)} · Spent {formatCurrency(m.spent)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="block text-xs text-slate-400">Remaining</span>
                      <span
                        className={`text-lg font-bold ${
                          isOver ? "text-red-600 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        {formatCurrency(m.remaining)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAddingFor({ year: m.year, month: m.month, pool: m.pool, spent: m.spent })}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap"
                    >
                      <span className="text-base leading-none">+</span> Add Expense
                    </button>
                  </div>
                </div>

                {m.expenses.length === 0 ? (
                  <p className="text-sm text-slate-400">No expenses logged yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                    {m.expenses.map((e) => (
                      <li key={e.id} className="py-2.5 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{e.name}</p>
                          <p className="text-xs text-slate-400">
                            {formatDate(e.date)} ·{" "}
                            {e.paymentMethod === "Online"
                              ? `Online${e.onlineProvider ? ` · ${e.onlineProvider}` : ""}`
                              : "Physical"}
                          </p>
                          {e.notes && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{e.notes}</p>}
                          {e.exceededSource && (
                            <p className="mt-1 inline-block rounded-full bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300 px-2 py-0.5 text-[11px] font-medium">
                              ⚠ Over budget — funded from: {e.exceededSource}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {formatCurrency(e.amount)}
                          </span>
                          <ConfirmDelete
                            label="Delete"
                            confirmLabel="Already spent this? Don't delete — click again to confirm"
                            onConfirm={() => deleteAllowanceExpense(e.id)}
                            className="!px-2 !py-1 !text-xs"
                          />
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {addingFor && (
        <AddAllowanceExpenseModal
          year={addingFor.year}
          month={addingFor.month}
          pool={addingFor.pool}
          spent={addingFor.spent}
          onClose={() => setAddingFor(null)}
        />
      )}
    </div>
  );
}
