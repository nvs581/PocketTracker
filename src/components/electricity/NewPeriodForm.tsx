"use client";

import { useState, useTransition } from "react";
import { createBillingPeriod } from "@/lib/actions";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

type TenantForEntry = {
  id: number;
  name: string;
  isMainMeterHolder: boolean;
  previousReading: number | null;
};

export default function NewPeriodForm({
  propertyId,
  tenants,
}: {
  propertyId: number;
  tenants: TenantForEntry[];
}) {
  const [paymentMethod, setPaymentMethod] = useState<"" | "Physical" | "Online">("");
  const [readings, setReadings] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submeterTenants = tenants.filter((t) => !t.isMainMeterHolder);

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createBillingPeriod(propertyId, formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form action={handleSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className={labelClass}>Month</label>
          <input type="month" name="month" required className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Payment Method</label>
          <select
            name="paymentMethod"
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value as "" | "Physical" | "Online")}
            className={inputClass}
          >
            <option value="">Unknown / not set</option>
            <option value="Physical">Physical</option>
            <option value="Online">Online</option>
          </select>
        </div>

        {paymentMethod === "Online" && (
          <div className="sm:col-span-2">
            <label className={labelClass}>Online Provider</label>
            <select name="onlineProvider" defaultValue="GCash" className={inputClass}>
              <option value="GCash">GCash</option>
              <option value="Other Bank">Other Bank</option>
            </select>
          </div>
        )}

        <div>
          <label className={labelClass}>Total Bill (₱)</label>
          <input type="number" name="totalBillPhp" step="0.01" required className={inputClass} />
        </div>
        <div>
          <label className={labelClass}>Total kWh (from receipt)</label>
          <input type="number" name="totalKwh" step="0.01" required className={inputClass} />
        </div>
      </div>

      <div>
        <label className={labelClass}>Tenant Readings</label>
        <div className="space-y-3">
          {submeterTenants.map((tenant) => {
            const value = readings[tenant.id];
            const previous = tenant.previousReading;
            const isNegativeDelta =
              value !== undefined && value !== "" && previous !== null && Number(value) < previous;
            return (
              <div
                key={tenant.id}
                className="grid grid-cols-1 sm:grid-cols-[1fr_1fr] gap-2 items-start rounded-lg border border-slate-200 dark:border-slate-700 p-3"
              >
                <div>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{tenant.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Previous reading: {previous !== null ? previous : "none recorded"}
                  </p>
                </div>
                <div>
                  <input
                    type="number"
                    step="0.01"
                    name={`reading_${tenant.id}`}
                    required
                    min={previous ?? undefined}
                    value={value ?? ""}
                    onChange={(e) => setReadings((r) => ({ ...r, [tenant.id]: e.target.value }))}
                    placeholder="Current cumulative reading (kWh)"
                    className={inputClass}
                  />
                  {isNegativeDelta && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1">
                      Can&apos;t be lower than the previous reading.
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <label className={labelClass}>Notes (optional)</label>
        <textarea name="notes" rows={2} className={inputClass} />
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          {pending ? "Saving…" : "Save Period"}
        </button>
      </div>
    </form>
  );
}
