"use client";

import { useState, useTransition } from "react";
import { updateBillingPeriodTotals } from "@/lib/actions";
import { centavosToPhp } from "@/lib/electricity-calc";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

export default function EditPeriodTotalsForm({
  periodId,
  propertyId,
  totalBillCentavos,
  totalKwh,
  paymentMethod,
  onlineProvider,
}: {
  periodId: number;
  propertyId: number;
  totalBillCentavos: number;
  totalKwh: number;
  paymentMethod: string | null;
  onlineProvider: string | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [paymentMethodValue, setPaymentMethodValue] = useState<"" | "Physical" | "Online">(
    paymentMethod === "Online" ? "Online" : paymentMethod === "Physical" ? "Physical" : ""
  );

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await updateBillingPeriodTotals(periodId, propertyId, formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <details className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700">
      <summary className="cursor-pointer text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
        Edit period
      </summary>
      <form action={handleSubmit} className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={labelClass}>Total Bill (₱)</label>
          <input
            type="number"
            step="0.01"
            name="totalBillPhp"
            defaultValue={centavosToPhp(totalBillCentavos)}
            required
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Total kWh</label>
          <input type="number" step="0.01" name="totalKwh" defaultValue={totalKwh} required className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Payment Method</label>
          <select
            name="paymentMethod"
            value={paymentMethodValue}
            onChange={(e) => setPaymentMethodValue(e.target.value as "" | "Physical" | "Online")}
            className={inputClass}
          >
            <option value="">Unknown / not set</option>
            <option value="Physical">Physical</option>
            <option value="Online">Online</option>
          </select>
        </div>
        {paymentMethodValue === "Online" && (
          <div>
            <label className={labelClass}>Online Provider</label>
            <select name="onlineProvider" defaultValue={onlineProvider ?? "GCash"} className={inputClass}>
              <option value="GCash">GCash</option>
              <option value="Other Bank">Other Bank</option>
            </select>
          </div>
        )}

        {error && <p className="sm:col-span-2 text-sm text-red-600 dark:text-red-400">{error}</p>}

        <div className="sm:col-span-2 flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </details>
  );
}
