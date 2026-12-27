"use client";

import { useMemo, useState } from "react";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  archiveExpense,
  deleteExpense,
  permanentDeleteExpense,
  restoreExpense,
} from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import ExpenseDeductionPopover from "./ExpenseDeductionPopover";
import type { ExpenseRow } from "@/lib/queries";

type Tab = "active" | "archive" | "bin";

function RowActions({ tab, expenseId }: { tab: Tab; expenseId: number }) {
  if (tab === "active") {
    return (
      <div className="flex justify-end gap-1">
        <form action={archiveExpense.bind(null, expenseId)}>
          <SubmitButton
            pendingText="Archiving…"
            className="rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            Archive
          </SubmitButton>
        </form>
        <ConfirmDelete label="Trash" onConfirm={deleteExpense.bind(null, expenseId)} className="!px-2 !py-1 !text-xs" />
      </div>
    );
  }

  if (tab === "archive") {
    return (
      <div className="flex justify-end gap-1">
        <form action={restoreExpense.bind(null, expenseId)}>
          <SubmitButton
            pendingText="Restoring…"
            className="rounded-md px-2 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
          >
            Restore
          </SubmitButton>
        </form>
        <ConfirmDelete label="Trash" onConfirm={deleteExpense.bind(null, expenseId)} className="!px-2 !py-1 !text-xs" />
      </div>
    );
  }

  return (
    <div className="flex justify-end gap-1">
      <form action={restoreExpense.bind(null, expenseId)}>
        <SubmitButton
          pendingText="Restoring…"
          className="rounded-md px-2 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
        >
          Restore
        </SubmitButton>
      </form>
      <ConfirmDelete
        label="Delete Forever"
        onConfirm={permanentDeleteExpense.bind(null, expenseId)}
        className="!px-2 !py-1 !text-xs"
      />
    </div>
  );
}

export default function ExpenseTable({ expenses, tab }: { expenses: ExpenseRow[]; tab: Tab }) {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  function toggle(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selectedTotal = useMemo(
    () => expenses.filter((e) => selectedIds.has(e.id)).reduce((sum, e) => sum + e.amount, 0),
    [expenses, selectedIds]
  );

  if (expenses.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400">
        No expenses here.
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {selectedIds.size > 0 && (
        <div className="flex items-center justify-between rounded-lg bg-indigo-50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 px-3 py-2 text-sm">
          <span className="text-indigo-800 dark:text-indigo-200">
            {selectedIds.size} selected · Total {formatCurrency(selectedTotal)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedIds(new Set())}
            className="text-indigo-700 dark:text-indigo-300 hover:underline"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* Mobile */}
      <div className="sm:hidden space-y-2">
        {expenses.map((e) => (
          <div
            key={e.id}
            className={`rounded-xl border p-4 ${
              selectedIds.has(e.id)
                ? "border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={selectedIds.has(e.id)}
                  onChange={() => toggle(e.id)}
                  className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                />
                {e.source === "loan" ? (
                  <ExpenseDeductionPopover expenseId={e.id} name={e.name} />
                ) : (
                  <span className="font-medium text-slate-900 dark:text-white">{e.name}</span>
                )}
              </div>
              <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(e.amount)}</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">{formatDate(e.date)}</p>
            <div className="mt-2">
              <RowActions tab={tab} expenseId={e.id} />
            </div>
          </div>
        ))}
      </div>

      {/* Desktop */}
      <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="px-3 py-3 w-8"></th>
              <th className="px-3 py-3">Name</th>
              <th className="px-3 py-3">Source</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3 text-right">Amount</th>
              <th className="px-3 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((e) => (
              <tr
                key={e.id}
                className={`border-b border-slate-100 dark:border-slate-700/50 last:border-0 ${
                  selectedIds.has(e.id)
                    ? "bg-indigo-50 dark:bg-indigo-900/20"
                    : "hover:bg-slate-50 dark:hover:bg-slate-700/30"
                }`}
              >
                <td className="px-3 py-3">
                  <input
                    type="checkbox"
                    checked={selectedIds.has(e.id)}
                    onChange={() => toggle(e.id)}
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                  />
                </td>
                <td className="px-3 py-3">
                  {e.source === "loan" ? (
                    <ExpenseDeductionPopover expenseId={e.id} name={e.name} />
                  ) : (
                    <span className="text-slate-900 dark:text-white">{e.name}</span>
                  )}
                </td>
                <td className="px-3 py-3">
                  {e.source === "loan" ? (
                    <span className="inline-block rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300 px-2 py-0.5 text-xs font-medium">
                      Loan
                    </span>
                  ) : (
                    <span className="text-slate-300 dark:text-slate-600">—</span>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                  {formatDate(e.date)}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap font-medium">
                  {formatCurrency(e.amount)}
                </td>
                <td className="px-3 py-3">
                  <RowActions tab={tab} expenseId={e.id} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
