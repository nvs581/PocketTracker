"use client";

import { useRef, useState, useTransition } from "react";
import Spinner from "./Spinner";

export default function ConfirmDelete({
  onConfirm,
  label = "Delete",
  confirmLabel = "Click again to confirm",
  pendingLabel = "Deleting…",
  className = "",
}: {
  onConfirm: () => void | Promise<void>;
  label?: string;
  confirmLabel?: string;
  pendingLabel?: string;
  className?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  function handleClick() {
    if (confirming) {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setConfirming(false);
      startTransition(async () => {
        await onConfirm();
      });
      return;
    }
    setConfirming(true);
    timeoutRef.current = setTimeout(() => setConfirming(false), 4000);
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      className={
        confirming
          ? `animate-pulse rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white transition-colors disabled:opacity-60 ${className}`
          : `inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors disabled:opacity-60 ${className}`
      }
    >
      {pending && <Spinner className="h-3.5 w-3.5" />}
      {pending ? pendingLabel : confirming ? confirmLabel : label}
    </button>
  );
}
