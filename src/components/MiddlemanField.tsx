"use client";

import { useState } from "react";

export default function MiddlemanField() {
  const [hasMiddleman, setHasMiddleman] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={hasMiddleman}
          onChange={(e) => setHasMiddleman(e.target.checked)}
          className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
        />
        Has middleman
      </label>
      {hasMiddleman && (
        <input
          type="text"
          name="middleman"
          required
          placeholder="Middleman name"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
      )}
    </div>
  );
}
