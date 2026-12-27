"use client";

import { useState, useTransition } from "react";
import { addAllowanceExpense } from "@/lib/actions";
import { formatCurrency } from "@/lib/format";
import Spinner from "@/components/Spinner";

const PROVIDERS = ["BPI", "MariBank", "BPI Banko", "GCash", "Others"];

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

export default function AddAllowanceExpenseModal({
  year,
  month,
  pool,
  spent,
  onClose,
}: {
  year: number;
  month: number;
  pool: number;
  spent: number;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Physical" | "Online">("Physical");
  const [provider, setProvider] = useState("BPI");
  const [exceededSource, setExceededSource] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const parsedAmount = parseFloat(amount) || 0;
  const wouldExceed = parsedAmount > 0 && spent + parsedAmount > pool;
  const exceededBy = spent + parsedAmount - pool;

  function handleAdd(formData: FormData) {
    setError(null);
    if (wouldExceed && !exceededSource.trim()) {
      setError("Please explain where the extra money is coming from.");
      return;
    }
    startTransition(async () => {
      try {
        await addAllowanceExpense(year, month, formData);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong.");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Add Expense</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="mb-4 flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-900/40 px-3 py-2 text-sm">
          <span className="text-slate-600 dark:text-slate-300">Remaining before this expense</span>
          <span className="font-semibold text-slate-900 dark:text-white">{formatCurrency(pool - spent)}</span>
        </div>

        <form action={handleAdd} className="space-y-3">
          <div>
            <label className={labelClass}>What is the expense?</label>
            <input name="name" required className={inputClass} />
          </div>

          <div>
            <label className={labelClass}>Amount</label>
            <input
              type="number"
              name="amount"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={inputClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Sent Via</label>
              <select
                name="paymentMethod"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as "Physical" | "Online")}
                className={inputClass}
              >
                <option value="Physical">Physical</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label className={labelClass}>Date</label>
              <input type="date" name="date" className={inputClass} />
            </div>
          </div>

          {paymentMethod === "Online" && (
            <div>
              <label className={labelClass}>Provider</label>
              <select
                name="onlineProviderChoice"
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className={inputClass}
              >
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          )}

          {paymentMethod === "Online" && provider === "Others" && (
            <div>
              <label className={labelClass}>Provider Name</label>
              <input name="onlineProviderOther" required className={inputClass} />
            </div>
          )}

          <div>
            <label className={labelClass}>Notes</label>
            <input name="notes" className={inputClass} />
          </div>

          {wouldExceed && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-3 space-y-2">
              <p className="text-sm font-medium text-red-700 dark:text-red-300">
                ⚠ This exceeds this month&apos;s allowance by {formatCurrency(exceededBy)}.
              </p>
              <div>
                <label className={labelClass}>Where are you getting the amount exceeded?</label>
                <textarea
                  name="exceededSource"
                  required
                  value={exceededSource}
                  onChange={(e) => setExceededSource(e.target.value)}
                  rows={2}
                  className={inputClass}
                />
              </div>
            </div>
          )}

          {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={pending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
            >
              {pending && <Spinner className="h-3.5 w-3.5" />}
              {pending ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
