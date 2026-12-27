"use client";

import { useEffect, useState } from "react";

export function ConnectionStatus() {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  // navigator.onLine is only a connection hint, not proof the server is reachable.
  if (online !== false) return null;
  return <div className="buta-state-banner" role="status" aria-live="polite">
    <strong>Device appears offline.</strong> You can review loaded demo records and use browser-local features.
    There is no database synchronization or offline upload queue yet. Do not assume changes will upload when the connection returns.
  </div>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: { label: string; onClick: () => void };
}) {
  return <div className="buta-empty-state" role="status">
    <strong>{title}</strong>
    <p>{description}</p>
    {action && <button type="button" onClick={action.onClick}>{action.label}</button>}
  </div>;
}

export function LoadingSkeleton({ label = "Loading saved records" }: { label?: string }) {
  return <div className="buta-loading-skeleton" role="status" aria-live="polite" aria-label={label} aria-busy="true">
    <span className="buta-skeleton-line buta-skeleton-title" />
    <span className="buta-skeleton-line" />
    <span className="buta-skeleton-line buta-skeleton-short" />
    <span className="sr-only">{label}…</span>
  </div>;
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? <small id={id} className="buta-field-error" role="alert">{message}</small> : null;
}
