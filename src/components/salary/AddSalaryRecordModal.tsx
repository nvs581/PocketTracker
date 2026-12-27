"use client";

import { useState, useTransition } from "react";
import { createSalaryRecord } from "@/lib/actions";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

export default function AddSalaryRecordModal() {
  const [open, setOpen] = useState(false);
  const [salaryType, setSalaryType] = useState<"employed" | "freelance">("employed");
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      await createSalaryRecord(formData);
      setOpen(false);
      setSalaryType("employed");
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
      >
        <span className="text-base leading-none">+</span> Add Record
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Add Salary Record</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form action={handleSubmit} className="grid grid-cols-1 gap-4">
              <div>
                <label className={labelClass}>Salary Type</label>
                <div className="flex gap-2">
                  {(["employed", "freelance"] as const).map((t) => (
                    <label
                      key={t}
                      className={`flex-1 flex items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm cursor-pointer transition-colors ${
                        salaryType === t
                          ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300"
                          : "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <input
                        type="radio"
                        name="salaryType"
                        value={t}
                        checked={salaryType === t}
                        onChange={() => setSalaryType(t)}
                        className="sr-only"
                      />
                      {t === "employed" ? "PH Employer" : "Freelance"}
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Amount</label>
                  <input type="number" name="amount" step="0.01" required className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Month</label>
                  <input type="month" name="month" required className={inputClass} />
                </div>
              </div>

              <div>
                <label className={labelClass}>Frequency</label>
                <select name="frequency" defaultValue="monthly" className={inputClass}>
                  <option value="monthly">Monthly</option>
                  <option value="bi-monthly">Bi-monthly</option>
                </select>
              </div>

              {salaryType === "employed" && (
                <div className="space-y-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>Period</label>
                      <select name="period" defaultValue="first" className={inputClass}>
                        <option value="first">1st Half</option>
                        <option value="second">2nd Half</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelClass}>Date Received</label>
                      <input type="date" name="dateReceived" className={inputClass} />
                    </div>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Manual payslip deductions (optional)
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className={labelClass}>SSS</label>
                      <input type="number" name="sssDeduction" step="0.01" className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>PhilHealth</label>
                      <input type="number" name="philhealthDeduction" step="0.01" className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Pag-IBIG</label>
                      <input type="number" name="pagibigDeduction" step="0.01" className={inputClass} />
                    </div>
                    <div>
                      <label className={labelClass}>Withholding Tax</label>
                      <input type="number" name="taxDeduction" step="0.01" className={inputClass} />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className={labelClass}>Notes</label>
                <textarea name="notes" rows={2} className={inputClass} />
              </div>

              <p className="text-xs text-slate-400">
                Freelance defaults, bills, and savings goals (configured under Defaults) will be
                auto-allocated when applicable.
              </p>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
                >
                  {pending ? "Saving…" : "Save Record"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
