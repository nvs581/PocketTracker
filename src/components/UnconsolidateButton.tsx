"use client";

import { useRef, useState, useTransition } from "react";
import { unconsolidateLoans } from "@/lib/actions";

export default function UnconsolidateButton({
  loanId,
  canUnconsolidate,
}: {
  loanId: number;
  canUnconsolidate: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleClick() {
    if (!canUnconsolidate) return;
    if (!confirming) {
      setConfirming(true);
      timeoutRef.current = setTimeout(() => setConfirming(false), 4000);
      return;
    }
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setConfirming(false);
    startTransition(() => {
      unconsolidateLoans(loanId);
    });
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!canUnconsolidate || pending}
      title={
        canUnconsolidate
          ? undefined
          : "New payments have been recorded since this loan was consolidated — delete them first to unconsolidate."
      }
      className={
        confirming
          ? "rounded-lg bg-amber-600 px-3 py-1.5 text-sm font-medium text-white transition-colors"
          : "rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 enabled:hover:bg-slate-100 dark:enabled:hover:bg-slate-800 enabled:text-slate-700 dark:enabled:text-slate-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      }
    >
      {pending ? "Unconsolidating…" : confirming ? "Click again to confirm" : "Unconsolidate"}
    </button>
  );
}
