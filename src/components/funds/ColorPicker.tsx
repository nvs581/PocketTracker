"use client";

import { useState } from "react";
import { randomColor } from "@/lib/color";

export default function ColorPicker({ defaultValue }: { defaultValue?: string }) {
  const [custom, setCustom] = useState(Boolean(defaultValue));
  const [color, setColor] = useState(() => defaultValue ?? randomColor());

  function toggleCustom(checked: boolean) {
    setCustom(checked);
    if (!checked) setColor(randomColor());
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name="color" value={color} />
      <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
        <input
          type="checkbox"
          checked={custom}
          onChange={(e) => toggleCustom(e.target.checked)}
          className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
        />
        Pick my own color
      </label>

      <div className="flex items-center gap-3">
        {custom ? (
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="h-9 w-14 rounded-lg border border-slate-300 dark:border-slate-600 bg-transparent cursor-pointer"
          />
        ) : (
          <>
            <span
              className="h-9 w-9 rounded-full border-2 border-slate-200 dark:border-slate-600"
              style={{ backgroundColor: color }}
            />
            <button
              type="button"
              onClick={() => setColor(randomColor())}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-3 py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              🎲 Shuffle
            </button>
          </>
        )}
      </div>
    </div>
  );
}
