"use client";

import { useTransition } from "react";
import { addFundEntry, deleteFundEntry } from "@/lib/actions";
import { formatCurrency } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import Spinner from "@/components/Spinner";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type Entry = { id: number; amount: number; heldAt: { name: string } };

export default function FundEntryPopover({
  fundId,
  year,
  month,
  entries,
  heldAtNames,
  onClose,
}: {
  fundId: number;
  year: number;
  month: number;
  entries: Entry[];
  heldAtNames: string[];
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const datalistId = `held-at-${fundId}`;

  function handleAdd(formData: FormData) {
    startTransition(async () => {
      await addFundEntry(fundId, year, month, formData);
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {MONTH_NAMES[month - 1]} {year}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {entries.length === 0 ? (
          <p className="text-sm text-slate-400 mb-4">No deposits recorded yet.</p>
        ) : (
          <ul className="space-y-1.5 mb-4">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between text-sm">
                <span className="text-slate-600 dark:text-slate-300">{e.heldAt.name}</span>
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-900 dark:text-white">
                    {formatCurrency(e.amount)}
                  </span>
                  <form action={deleteFundEntry.bind(null, e.id)}>
                    <SubmitButton pendingText="Removing…" className="text-xs text-slate-400 hover:text-red-500">
                      Remove
                    </SubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form action={handleAdd} className="flex items-end gap-2 border-t border-slate-100 dark:border-slate-700 pt-4">
          <div className="flex-1">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Held at</label>
            <input
              name="heldAt"
              list={datalistId}
              required
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <datalist id={datalistId}>
              {heldAtNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </div>
          <div className="w-28">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Amount</label>
            <input
              type="number"
              name="amount"
              step="0.01"
              required
              className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-3 py-1.5 text-sm font-semibold text-white transition-colors"
          >
            {pending && <Spinner className="h-3.5 w-3.5" />}
            {pending ? "Adding…" : "Add"}
          </button>
        </form>
      </div>
    </div>
  );
}
