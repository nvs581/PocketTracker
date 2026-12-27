"use client";

import { useState } from "react";
import Link from "next/link";
import { formatCurrency, formatMonth } from "@/lib/format";
import { centavosToPhp } from "@/lib/electricity-calc";
import { trashProperty, restoreProperty, permanentDeleteProperty } from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import type { ElectricityPropertyRow } from "@/lib/queries";

const STRATEGY_LABELS: Record<string, string> = {
  MAIN_TENANT_RESIDUAL: "One tenant is the main meter",
  SHARED_LOSS_SPLIT: "All tenants share one main meter",
};

type Tab = "properties" | "archive" | "bin";

function ActivePropertyCard({ property: p }: { property: ElectricityPropertyRow }) {
  return (
    <Link
      href={`/electricity/${p.id}`}
      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 transition-all"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{p.name}</h2>
        <span className="rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2.5 py-1 text-xs font-medium whitespace-nowrap">
          {p.tenantCount} tenant{p.tenantCount === 1 ? "" : "s"}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{STRATEGY_LABELS[p.strategy]}</p>

      {p.latestPeriodMonth && (
        <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 flex items-end justify-between gap-2">
          <div>
            <p className="text-xs text-slate-400 dark:text-slate-500">{formatMonth(p.latestPeriodMonth)}</p>
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              {p.latestPeriodBillCentavos !== null
                ? formatCurrency(centavosToPhp(p.latestPeriodBillCentavos))
                : "—"}
            </p>
          </div>
          {p.unpaidCount > 0 ? (
            <span className="rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-2.5 py-1 text-xs font-medium whitespace-nowrap">
              {p.unpaidCount} unpaid
            </span>
          ) : (
            <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-xs font-medium whitespace-nowrap">
              All paid
            </span>
          )}
        </div>
      )}
    </Link>
  );
}

function InactivePropertyCard({ property: p, tab }: { property: ElectricityPropertyRow; tab: "archive" | "bin" }) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <div className="flex items-start justify-between gap-2">
        <Link
          href={`/electricity/${p.id}`}
          className="text-lg font-semibold text-slate-900 dark:text-white hover:underline"
        >
          {p.name}
        </Link>
        <span className="rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2.5 py-1 text-xs font-medium whitespace-nowrap">
          {p.tenantCount} tenant{p.tenantCount === 1 ? "" : "s"}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{STRATEGY_LABELS[p.strategy]}</p>

      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2">
        <form action={restoreProperty.bind(null, p.id)}>
          <SubmitButton
            pendingText="Restoring…"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
          >
            Restore
          </SubmitButton>
        </form>
        {tab === "archive" ? (
          <ConfirmDelete label="Trash" onConfirm={trashProperty.bind(null, p.id)} />
        ) : (
          <ConfirmDelete label="Delete Forever" onConfirm={permanentDeleteProperty.bind(null, p.id)} />
        )}
      </div>
    </div>
  );
}

function PropertyGrid({ properties, empty }: { properties: ElectricityPropertyRow[]; empty: string }) {
  if (properties.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        {empty}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {properties.map((p) => (
        <ActivePropertyCard key={p.id} property={p} />
      ))}
    </div>
  );
}

export default function ElectricityPageClient({
  active,
  archived,
  trashed,
}: {
  active: ElectricityPropertyRow[];
  archived: ElectricityPropertyRow[];
  trashed: ElectricityPropertyRow[];
}) {
  const [tab, setTab] = useState<Tab>("properties");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Properties</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">Every meter you&apos;re tracking bills for.</p>
        </div>
        {tab === "properties" && (
          <div className="flex items-center gap-2">
            <Link
              href="/electricity/import"
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              Import
            </Link>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- file download from a route handler, not a page navigation */}
            <a
              href="/electricity/export"
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap"
            >
              Export
            </a>
            <Link
              href="/electricity/new"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap"
            >
              <span className="text-base leading-none">+</span> New property
            </Link>
          </div>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
        {(
          [
            ["properties", "Properties"],
            ["archive", `Archive (${archived.length})`],
            ["bin", `Bin (${trashed.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              tab === key
                ? "border-indigo-500 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "properties" && (
        <PropertyGrid properties={active} empty="No properties yet. Add one to start tracking tenant electricity bills." />
      )}

      {tab === "archive" &&
        (archived.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No archived properties.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {archived.map((p) => (
              <InactivePropertyCard key={p.id} property={p} tab="archive" />
            ))}
          </div>
        ))}

      {tab === "bin" &&
        (trashed.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Bin is empty.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {trashed.map((p) => (
              <InactivePropertyCard key={p.id} property={p} tab="bin" />
            ))}
          </div>
        ))}
    </div>
  );
}
