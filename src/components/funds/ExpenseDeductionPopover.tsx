"use client";

import { useState, useTransition } from "react";
import { getExpenseDeductionDetails } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/format";

type Details = {
  principalAmount: number;
  currentAmount: number;
  totalDeducted: number;
  payments: { id: number; amount: number; transactionDate: Date }[];
};

export default function ExpenseDeductionPopover({
  expenseId,
  name,
}: {
  expenseId: number;
  name: string;
}) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<Details | null>(null);
  const [pending, startTransition] = useTransition();

  function handleOpen() {
    setOpen(true);
    startTransition(async () => {
      const result = await getExpenseDeductionDetails(expenseId);
      setDetails(result as Details | null);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="text-left underline decoration-dotted underline-offset-2 text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400"
      >
        {name}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{name}</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            {pending || !details ? (
              <p className="text-sm text-slate-400">Loading…</p>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="block text-xs text-slate-400">Original Principal</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(details.principalAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Current Amount</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatCurrency(details.currentAmount)}
                    </span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-xs text-slate-400">Total Deducted</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(details.totalDeducted)}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                    Payments
                  </span>
                  {details.payments.length === 0 ? (
                    <p className="text-sm text-slate-400">No payments yet.</p>
                  ) : (
                    <ul className="space-y-1.5 max-h-48 overflow-y-auto">
                      {details.payments.map((p) => (
                        <li key={p.id} className="flex justify-between text-sm">
                          <span className="text-slate-500 dark:text-slate-400">
                            {formatDate(p.transactionDate)}
                          </span>
                          <span className="text-slate-800 dark:text-slate-100">
                            {formatCurrency(p.amount)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
