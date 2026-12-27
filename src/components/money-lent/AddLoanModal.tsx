"use client";

import { useState, useTransition } from "react";
import { createLoan } from "@/lib/actions";
import MiddlemanField from "@/components/MiddlemanField";
import NoInterestToggle from "@/components/NoInterestToggle";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

export default function AddLoanModal() {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await createLoan(formData);
      setOpen(false);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
      >
        <span className="text-base leading-none">+</span> Add Loan
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Add Loan</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form action={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelClass}>Borrower Name</label>
                <input name="name" required className={inputClass} />
              </div>

              <div className="sm:col-span-2">
                <MiddlemanField />
              </div>

              <div>
                <label className={labelClass}>Principal Amount</label>
                <input type="number" name="principal" step="0.01" required className={inputClass} />
              </div>

              <div>
                <label className={labelClass}>Date</label>
                <input type="date" name="date" className={inputClass} />
                <p className="text-xs text-slate-400 mt-1">Leave empty for today</p>
              </div>

              <div className="sm:col-span-2">
                <NoInterestToggle />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    name="fromBalance"
                    value="true"
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                  />
                  From balance
                </label>
                <p className="text-xs text-slate-400 mt-1">
                  Marks this loan as funded from your bank balance.
                </p>
              </div>

              <fieldset className="sm:col-span-2">
                <legend className={labelClass}>Loan Type</legend>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input type="radio" name="loanType" value="to_others" defaultChecked />
                    Loaned to Others
                  </label>
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input type="radio" name="loanType" value="to_self" />
                    Loaned to Self
                  </label>
                </div>
              </fieldset>

              <div className="sm:col-span-2 flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
                >
                  {pending ? "Saving…" : "Save Loan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
