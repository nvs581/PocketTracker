"use client";

import { useState, useTransition } from "react";
import { createSavingsFund, updateSavingsFund } from "@/lib/actions";
import ColorPicker from "./ColorPicker";
import type { SavingsFundWithRelations } from "@/lib/queries";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

export default function AddFundModal({ fund }: { fund?: SavingsFundWithRelations }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const isEdit = Boolean(fund);

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      if (fund) {
        await updateSavingsFund(fund.id, formData);
      } else {
        await createSavingsFund(formData);
      }
      setOpen(false);
    });
  }

  return (
    <>
      {isEdit ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-xs text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
        >
          Edit
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          <span className="text-base leading-none">+</span> Add Fund
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {isEdit ? "Edit Fund" : "Add Fund"}
              </h2>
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
                <label className={labelClass}>Name</label>
                <input name="name" required defaultValue={fund?.name} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Code</label>
                <input name="code" defaultValue={fund?.code} placeholder="e.g. EMRG" className={inputClass} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Goal</label>
                  <input type="number" name="goal" step="0.01" required defaultValue={fund?.goal} className={inputClass} />
                </div>
                <div>
                  <label className={labelClass}>Per Month</label>
                  <input type="number" name="perMonth" step="0.01" required defaultValue={fund?.perMonth} className={inputClass} />
                </div>
              </div>
              <div>
                <label className={labelClass}>Color</label>
                <ColorPicker defaultValue={fund?.color} />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={pending}
                  className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
                >
                  {pending ? "Saving…" : "Save Fund"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
