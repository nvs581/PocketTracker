"use client";

import { useState, useTransition } from "react";
import { deleteBankBalance, saveBankBalance } from "@/lib/actions";
import { formatCurrency } from "@/lib/format";
import SubmitButton from "@/components/SubmitButton";
import Spinner from "@/components/Spinner";
import type { BankBalance } from "@/generated/prisma/client";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";

export default function BankBalancesCard({ banks }: { banks: BankBalance[] }) {
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();

  const total = banks.reduce((sum, b) => sum + b.amount, 0);

  function handleAdd(formData: FormData) {
    startTransition(async () => {
      await saveBankBalance(formData);
      setAdding(false);
    });
  }

  function handleEdit(formData: FormData) {
    startTransition(async () => {
      await saveBankBalance(formData);
      setEditingId(null);
    });
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Bank Balances</h2>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          {adding ? "Cancel" : "+ Add Bank"}
        </button>
      </div>

      {adding && (
        <form
          action={handleAdd}
          className="mb-3 flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3"
        >
          <div className="flex-1 min-w-[120px]">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Bank name</label>
            <input name="bankName" required className={inputClass} />
          </div>
          <div className="w-32">
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Amount</label>
            <input type="number" name="amount" step="0.01" required className={inputClass} />
          </div>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
          >
            {pending && <Spinner className="h-3 w-3" />}
            {pending ? "Saving…" : "Save"}
          </button>
        </form>
      )}

      {banks.length === 0 && !adding ? (
        <p className="text-sm text-slate-400">No bank accounts yet.</p>
      ) : (
        <div className="space-y-1.5">
          {banks.map((bank) =>
            editingId === bank.id ? (
              <form
                key={bank.id}
                action={handleEdit}
                className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-2"
              >
                <input type="hidden" name="id" value={bank.id} />
                <input name="bankName" defaultValue={bank.bankName} required className={`${inputClass} flex-1 min-w-[100px]`} />
                <input type="number" name="amount" step="0.01" defaultValue={bank.amount} required className={`${inputClass} w-28`} />
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-2.5 py-1 text-xs font-medium text-white transition-colors"
                >
                  {pending && <Spinner className="h-3 w-3" />}
                  {pending ? "Saving…" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div
                key={bank.id}
                className="flex items-center justify-between rounded-lg px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors"
              >
                <span className="text-sm text-slate-700 dark:text-slate-200">{bank.bankName}</span>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-slate-900 dark:text-white">
                    {formatCurrency(bank.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditingId(bank.id)}
                    className="text-xs text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    Edit
                  </button>
                  <form action={deleteBankBalance.bind(null, bank.id)}>
                    <SubmitButton pendingText="Deleting…" className="text-xs text-slate-400 hover:text-red-500">
                      Delete
                    </SubmitButton>
                  </form>
                </div>
              </div>
            )
          )}
        </div>
      )}

      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 flex justify-between text-sm">
        <span className="font-medium text-slate-600 dark:text-slate-300">Total in Banks</span>
        <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(total)}</span>
      </div>
    </div>
  );
}
