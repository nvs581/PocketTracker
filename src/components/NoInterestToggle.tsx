"use client";

import { useState } from "react";

export default function NoInterestToggle() {
  const [noInterest, setNoInterest] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={noInterest}
          onChange={(e) => setNoInterest(e.target.checked)}
          className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
        />
        No interest
      </label>
      {noInterest ? (
        <input type="hidden" name="interestRate" value="0" />
      ) : (
        <input
          type="number"
          name="interestRate"
          step="0.1"
          required
          placeholder="Interest rate %"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      )}
    </div>
  );
}
