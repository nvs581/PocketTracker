"use client";

import { useState } from "react";

export default function InfoTooltip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="relative inline-block ml-1 align-middle">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-[9px] font-bold text-slate-600 dark:text-slate-300 leading-none"
        aria-label="More info"
      >
        i
      </button>
      {open && (
        <span className="absolute z-10 left-1/2 -translate-x-1/2 bottom-full mb-1.5 w-48 rounded-lg bg-slate-900 dark:bg-slate-700 px-2.5 py-1.5 text-[11px] leading-snug text-white shadow-lg">
          {text}
        </span>
      )}
    </span>
  );
}
