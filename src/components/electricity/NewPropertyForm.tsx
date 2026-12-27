"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { createProperty } from "@/lib/actions";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

type TenantRow = { key: number };

export default function NewPropertyForm() {
  const nextKey = useRef(1);
  const [tenants, setTenants] = useState<TenantRow[]>([{ key: 0 }, { key: 1 }]);
  const [strategy, setStrategy] = useState<"MAIN_TENANT_RESIDUAL" | "SHARED_LOSS_SPLIT">("MAIN_TENANT_RESIDUAL");
  const [mainMeterHolderIndex, setMainMeterHolderIndex] = useState<number | null>(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function addTenant() {
    setTenants((rows) => [...rows, { key: nextKey.current++ }]);
  }

  function removeTenant(index: number) {
    setTenants((rows) => rows.filter((_, i) => i !== index));
    setMainMeterHolderIndex((current) => {
      if (current === null) return current;
      if (current === index) return null;
      return current > index ? current - 1 : current;
    });
  }

  function handleSubmit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await createProperty(formData);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form action={handleSubmit} className="space-y-5">
      <div>
        <label className={labelClass}>Property name</label>
        <input
          name="propertyName"
          required
          className={inputClass}
          placeholder="e.g. Building 88, First Floor - 89"
        />
      </div>

      <fieldset>
        <legend className={labelClass}>Billing mode</legend>
        <div className="space-y-2">
          <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="radio"
              name="strategy"
              value="MAIN_TENANT_RESIDUAL"
              checked={strategy === "MAIN_TENANT_RESIDUAL"}
              onChange={() => setStrategy("MAIN_TENANT_RESIDUAL")}
              className="mt-1"
            />
            <span>
              <span className="font-medium">One tenant is the main meter</span>
              <br />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Two or more tenants. One of them is the main meter itself and absorbs whatever&apos;s left after the
                others (on submeters) are billed for exactly what they used.
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="radio"
              name="strategy"
              value="SHARED_LOSS_SPLIT"
              checked={strategy === "SHARED_LOSS_SPLIT"}
              onChange={() => setStrategy("SHARED_LOSS_SPLIT")}
              className="mt-1"
            />
            <span>
              <span className="font-medium">All tenants share one main meter</span>
              <br />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Two or more tenants, each on their own submeter, all wired off one shared main meter that isn&apos;t
                any tenant&apos;s own. Any unmetered loss is split between all of them by usage share.
              </span>
            </span>
          </label>
        </div>
      </fieldset>

      <div>
        <div className="flex items-center justify-between mb-2">
          <label className={labelClass}>
            Tenants{" "}
            {strategy === "MAIN_TENANT_RESIDUAL"
              ? "(how many are connected to the main meter)"
              : "(each on their own submeter)"}
          </label>
          <button
            type="button"
            onClick={addTenant}
            className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            + Add tenant
          </button>
        </div>

        <div className="space-y-3">
          {tenants.map((row, index) => {
            const isMain = strategy === "MAIN_TENANT_RESIDUAL" && mainMeterHolderIndex === index;
            return (
              <div
                key={row.key}
                className="grid grid-cols-1 sm:grid-cols-[auto_1fr_1fr_auto] gap-2 items-center rounded-lg border border-slate-200 dark:border-slate-700 p-3"
              >
                {strategy === "MAIN_TENANT_RESIDUAL" && (
                  <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    <input
                      type="radio"
                      name="mainMeterHolder"
                      value={index}
                      checked={mainMeterHolderIndex === index}
                      onChange={() => setMainMeterHolderIndex(index)}
                    />
                    Main meter
                  </label>
                )}
                <input
                  name="tenantName"
                  required
                  placeholder={`Tenant ${index + 1} name`}
                  className={inputClass}
                />
                <input
                  name="tenantStartingReading"
                  type="number"
                  step="0.01"
                  readOnly={isMain}
                  required={!isMain}
                  placeholder={isMain ? "n/a" : "Starting reading (kWh)"}
                  className={`${inputClass} ${isMain ? "opacity-50 cursor-not-allowed" : ""}`}
                />
                {tenants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTenant(index)}
                    className="justify-self-end text-xs text-red-600 dark:text-red-400 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
          {strategy === "MAIN_TENANT_RESIDUAL"
            ? "Mark which tenant is the main meter holder using the radio button on their row. Everyone else needs a starting submeter reading."
            : "Every tenant needs a starting submeter reading."}
        </p>
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex justify-end gap-3">
        <Link
          href="/electricity"
          className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          {pending ? "Saving…" : "Create property"}
        </button>
      </div>
    </form>
  );
}
