"use client";

import { useMemo, useState, useTransition } from "react";
import { addFundWithdrawal, deleteFundWithdrawal, deleteSavingsFund, updateHeldAtRate } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/format";
import AddFundModal from "./AddFundModal";
import FundEntryPopover from "./FundEntryPopover";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import Spinner from "@/components/Spinner";
import type { SavingsFundWithRelations } from "@/lib/queries";

const MONTH_ABBR = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

export default function FundCard({
  fund,
  year,
}: {
  fund: SavingsFundWithRelations;
  year: number;
}) {
  const [openMonth, setOpenMonth] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const totalSaved = fund.entries.reduce((sum, e) => sum + e.amount, 0);
  const progressPct = fund.goal > 0 ? Math.min(100, (totalSaved / fund.goal) * 100) : 0;

  const monthTotals = useMemo(() => {
    const totals = new Array(12).fill(0) as number[];
    for (const e of fund.entries) {
      if (e.year === year) totals[e.month - 1] += e.amount;
    }
    return totals;
  }, [fund.entries, year]);

  const heldAtNames = fund.heldAt.map((h) => h.name);

  const heldAtRollup = useMemo(() => {
    return fund.heldAt.map((h) => {
      const deposited = fund.entries.filter((e) => e.heldAtId === h.id).reduce((s, e) => s + e.amount, 0);
      const withdrawn = fund.withdrawals
        .filter((w) => w.heldAtId === h.id)
        .reduce((s, w) => s + w.amount, 0);
      return { ...h, balance: deposited - withdrawn };
    });
  }, [fund.heldAt, fund.entries, fund.withdrawals]);

  const entriesForMonth = openMonth
    ? fund.entries
        .filter((e) => e.year === year && e.month === openMonth)
        .map((e) => ({ ...e, heldAt: fund.heldAt.find((h) => h.id === e.heldAtId) ?? { name: "?" } }))
    : [];

  function handleRateSave(heldAtId: number, formData: FormData) {
    startTransition(async () => {
      await updateHeldAtRate(heldAtId, formData);
    });
  }

  function handleAddWithdrawal(formData: FormData) {
    startTransition(async () => {
      await addFundWithdrawal(fund.id, formData);
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className="h-3 w-3 rounded-full shrink-0"
            style={{ backgroundColor: fund.color }}
          />
          <div>
            <h3 className="font-semibold text-slate-900 dark:text-white">{fund.name}</h3>
            <p className="text-xs text-slate-400">{fund.code}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <AddFundModal fund={fund} />
          <ConfirmDelete label="Delete" onConfirm={deleteSavingsFund.bind(null, fund.id)} className="!px-2 !py-1 !text-xs" />
        </div>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
          <span>{formatCurrency(totalSaved)} saved</span>
          <span>{formatCurrency(fund.goal)} goal</span>
        </div>
        <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{ width: `${progressPct}%`, backgroundColor: fund.color }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-12 gap-1">
        {MONTH_ABBR.map((label, i) => {
          const month = i + 1;
          const amount = monthTotals[i];
          const filled = amount > 0;
          return (
            <button
              key={month}
              type="button"
              onClick={() => setOpenMonth(month)}
              title={`${label}: ${formatCurrency(amount)}`}
              className={`aspect-square rounded-md text-[10px] font-medium flex items-center justify-center transition-colors ${
                filled
                  ? "text-white"
                  : "bg-slate-100 dark:bg-slate-700 text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-600"
              }`}
              style={filled ? { backgroundColor: fund.color } : undefined}
            >
              {label}
            </button>
          );
        })}
      </div>

      {heldAtRollup.length > 0 && (
        <div className="mt-4 space-y-1.5">
          <span className="block text-xs font-medium text-slate-500 dark:text-slate-400">Held At</span>
          {heldAtRollup.map((h) => (
            <div key={h.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-slate-600 dark:text-slate-300 truncate">{h.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <form action={handleRateSave.bind(null, h.id)} className="flex items-center gap-1">
                  <input
                    name="rate"
                    defaultValue={h.rate ?? ""}
                    placeholder="rate"
                    className="w-14 rounded border border-slate-200 dark:border-slate-600 bg-transparent px-1 py-0.5 text-xs text-slate-500 dark:text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={pending}
                    className="inline-flex items-center gap-1 text-xs text-indigo-500 hover:underline disabled:opacity-60"
                  >
                    {pending && <Spinner className="h-3 w-3" />}
                    Save
                  </button>
                </form>
                <span className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                  {formatCurrency(h.balance)}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <details className="mt-4 border-t border-slate-100 dark:border-slate-700 pt-3">
        <summary className="cursor-pointer text-xs font-medium text-slate-500 dark:text-slate-400">
          Withdrawals ({fund.withdrawals.length})
        </summary>
        <div className="mt-3 space-y-3">
          {fund.withdrawals.length > 0 && (
            <ul className="space-y-1.5">
              {fund.withdrawals.map((w) => (
                <li key={w.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatDate(w.date)}{w.note ? ` · ${w.note}` : ""}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-red-600 dark:text-red-400">
                      -{formatCurrency(w.amount)}
                    </span>
                    <form action={deleteFundWithdrawal.bind(null, w.id)}>
                      <SubmitButton pendingText="Removing…" className="text-xs text-slate-400 hover:text-red-500">
                        Remove
                      </SubmitButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <form action={handleAddWithdrawal} className="flex flex-wrap items-end gap-2">
            <div className="w-24">
              <label className="block text-xs text-slate-400 mb-1">Amount</label>
              <input
                type="number"
                name="amount"
                step="0.01"
                required
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            {fund.heldAt.length > 0 && (
              <div className="w-28">
                <label className="block text-xs text-slate-400 mb-1">Held at</label>
                <select
                  name="heldAtId"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
                >
                  {fund.heldAt.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex-1 min-w-[100px]">
              <label className="block text-xs text-slate-400 mb-1">Note</label>
              <input
                name="note"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition-colors"
            >
              {pending && <Spinner className="h-3 w-3" />}
              {pending ? "Withdrawing…" : "Withdraw"}
            </button>
          </form>
        </div>
      </details>

      {openMonth && (
        <FundEntryPopover
          fundId={fund.id}
          year={year}
          month={openMonth}
          entries={entriesForMonth}
          heldAtNames={heldAtNames}
          onClose={() => setOpenMonth(null)}
        />
      )}
    </div>
  );
}
