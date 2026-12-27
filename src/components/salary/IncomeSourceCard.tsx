"use client";

import { useState, useTransition } from "react";
import {
  addBudgetCategory,
  addIncomeSplit,
  deleteBudgetCategory,
  deleteIncomeSource,
  deleteIncomeSplit,
  updateIncomeSourceName,
  updateIncomeSplit,
} from "@/lib/actions";
import { formatCurrency } from "@/lib/format";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import Spinner from "@/components/Spinner";
import type { IncomeSourceWithRelations } from "@/lib/queries";

const inputClass =
  "rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";

export default function IncomeSourceCard({ source }: { source: IncomeSourceWithRelations }) {
  const [addingSplit, setAddingSplit] = useState(false);
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryMode, setCategoryMode] = useState<"percent" | "fixed">("percent");
  const [pending, startTransition] = useTransition();
  const [savingName, startNameTransition] = useTransition();

  const sourceTotal = source.splits.reduce((sum, s) => sum + s.amount, 0);

  function handleNameBlur(e: React.FocusEvent<HTMLInputElement>) {
    const fd = new FormData();
    fd.set("name", e.target.value);
    startNameTransition(async () => updateIncomeSourceName(source.id, fd));
  }

  function handleAddSplit(formData: FormData) {
    startTransition(async () => {
      await addIncomeSplit(source.id, formData);
      setAddingSplit(false);
    });
  }

  function handleAddCategory(formData: FormData) {
    startTransition(async () => {
      await addBudgetCategory(source.id, formData);
      setAddingCategory(false);
      setCategoryMode("percent");
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex-1 min-w-0 flex items-center gap-1.5">
          <input
            defaultValue={source.name}
            onBlur={handleNameBlur}
            className="flex-1 min-w-0 rounded-md border border-transparent hover:border-slate-300 dark:hover:border-slate-600 bg-transparent px-1.5 py-1 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
          />
          {savingName && <Spinner className="h-3.5 w-3.5 shrink-0 text-slate-400" />}
        </div>
        <ConfirmDelete label="Remove" onConfirm={() => deleteIncomeSource(source.id)} />
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Splits</span>
          <button
            type="button"
            onClick={() => setAddingSplit((v) => !v)}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            {addingSplit ? "Cancel" : "+ Add"}
          </button>
        </div>

        {addingSplit && (
          <form action={handleAddSplit} className="flex items-center gap-2 mb-2">
            <input name="label" placeholder="Label" required className={`${inputClass} flex-1 min-w-0`} />
            <input type="number" name="amount" step="0.01" placeholder="Amount" required className={`${inputClass} w-24`} />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-2.5 py-1 text-xs font-medium text-white transition-colors"
            >
              {pending && <Spinner className="h-3 w-3" />}
              {pending ? "Saving…" : "Save"}
            </button>
          </form>
        )}

        {source.splits.length === 0 ? (
          <p className="text-sm text-slate-400">No splits yet.</p>
        ) : (
          <ul className="space-y-1">
            {source.splits.map((s) => (
              <li key={s.id} className="flex items-center gap-2 text-sm">
                <form
                  action={(fd) => startTransition(async () => updateIncomeSplit(s.id, fd))}
                  className="flex flex-1 min-w-0 items-center gap-2"
                >
                  <input name="label" defaultValue={s.label} onBlur={(e) => e.currentTarget.form?.requestSubmit()} className={`${inputClass} flex-1 min-w-0`} />
                  <input
                    type="number"
                    name="amount"
                    step="0.01"
                    defaultValue={s.amount}
                    onBlur={(e) => e.currentTarget.form?.requestSubmit()}
                    className={`${inputClass} w-24`}
                  />
                </form>
                <form action={deleteIncomeSplit.bind(null, s.id)}>
                  <SubmitButton className="text-xs text-slate-400 hover:text-red-500">×</SubmitButton>
                </form>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-700 flex justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">Source Total</span>
          <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(sourceTotal)}</span>
        </div>
      </div>

      <div className="border-t border-slate-100 dark:border-slate-700 pt-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Where it goes</span>
          <button
            type="button"
            onClick={() => setAddingCategory((v) => !v)}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            {addingCategory ? "Cancel" : "+ Add"}
          </button>
        </div>

        {addingCategory && (
          <form action={handleAddCategory} className="space-y-2 mb-2 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-2">
            <input name="name" placeholder="Category name" required className={`${inputClass} w-full`} />
            <div className="flex items-center gap-2">
              <select
                name="mode"
                value={categoryMode}
                onChange={(e) => setCategoryMode(e.target.value as "percent" | "fixed")}
                className={inputClass}
              >
                <option value="percent">%</option>
                <option value="fixed">₱</option>
              </select>
              <input
                type="number"
                name="value"
                step="0.01"
                placeholder={categoryMode === "percent" ? "Percent" : "Amount"}
                required
                className={`${inputClass} flex-1 min-w-0`}
              />
              <button
                type="submit"
                disabled={pending}
                className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-2.5 py-1 text-xs font-medium text-white transition-colors"
              >
                {pending && <Spinner className="h-3 w-3" />}
                {pending ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        )}

        {source.categories.length === 0 ? (
          <p className="text-sm text-slate-400">No categories yet.</p>
        ) : (
          <ul className="space-y-1.5">
            {source.categories.map((c) => {
              const amount = c.mode === "fixed" ? c.value : (c.value / 100) * sourceTotal;
              return (
                <li key={c.id} className="flex items-center justify-between gap-2 text-sm">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: c.hex }} />
                    <span className="truncate text-slate-700 dark:text-slate-200">{c.name}</span>
                    <span className="text-xs text-slate-400 shrink-0">
                      {c.mode === "fixed" ? formatCurrency(c.value) : `${c.value}%`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-medium text-slate-900 dark:text-white">{formatCurrency(amount)}</span>
                    <form action={deleteBudgetCategory.bind(null, c.id)}>
                      <SubmitButton className="text-xs text-slate-400 hover:text-red-500">×</SubmitButton>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
