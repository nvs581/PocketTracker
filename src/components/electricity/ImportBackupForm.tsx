"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { importElectricityBackup } from "@/lib/actions";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";

type Result = { properties: number; rows: number; warnings: string[] };

export default function ImportBackupForm() {
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    setError(null);
    setResult(null);
    startTransition(async () => {
      const res = await importElectricityBackup(formData);
      if (res?.error) {
        setError(res.error);
        return;
      }
      if (res?.imported) setResult({ ...res.imported, warnings: res.warnings ?? [] });
    });
  }

  if (result) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-emerald-600 dark:text-emerald-400">
          Imported {result.properties} propert{result.properties === 1 ? "y" : "ies"} ({result.rows} rows).
        </p>
        {result.warnings.length > 0 && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-300 mb-1">
              {result.warnings.length} value{result.warnings.length === 1 ? "" : "s"} recomputed differently than the
              file (still imported using the recomputed value):
            </p>
            <ul className="text-xs text-amber-700 dark:text-amber-300 space-y-0.5">
              {result.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        )}
        <Link
          href="/electricity"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          View Properties
        </Link>
      </div>
    );
  }

  return (
    <form action={handleSubmit} className="space-y-5">
      <div>
        <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
          Exported .xlsx file
        </label>
        <input type="file" name="file" accept=".xlsx" required className={inputClass} />
      </div>

      {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors"
        >
          {pending ? "Importing…" : "Import"}
        </button>
      </div>
    </form>
  );
}
