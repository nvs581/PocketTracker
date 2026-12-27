"use client";

import { useState } from "react";
import Link from "next/link";
import { formatCurrency, formatMonth } from "@/lib/format";
import { centavosToPhp } from "@/lib/electricity-calc";
import {
  archiveBillingPeriod,
  trashBillingPeriod,
  restoreBillingPeriod,
  permanentDeleteBillingPeriod,
} from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import type { BillingPeriodRow } from "@/lib/queries";

type Tab = "active" | "archive" | "bin";

function RowActions({ propertyId, periodId, tab }: { propertyId: number; periodId: number; tab: Tab }) {
  if (tab === "active") {
    return (
      <div className="flex justify-end gap-1">
        <form action={archiveBillingPeriod.bind(null, periodId, propertyId)}>
          <SubmitButton
            pendingText="Archiving…"
            className="rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            Archive
          </SubmitButton>
        </form>
        <ConfirmDelete
          label="Trash"
          onConfirm={trashBillingPeriod.bind(null, periodId, propertyId)}
          className="!px-2 !py-1 !text-xs"
        />
      </div>
    );
  }

  if (tab === "archive") {
    return (
      <div className="flex justify-end gap-1">
        <form action={restoreBillingPeriod.bind(null, periodId, propertyId)}>
          <SubmitButton
            pendingText="Restoring…"
            className="rounded-md px-2 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
          >
            Restore
          </SubmitButton>
        </form>
        <ConfirmDelete
          label="Trash"
          onConfirm={trashBillingPeriod.bind(null, periodId, propertyId)}
          className="!px-2 !py-1 !text-xs"
        />
      </div>
    );
  }

  return (
    <div className="flex justify-end gap-1">
      <form action={restoreBillingPeriod.bind(null, periodId, propertyId)}>
        <SubmitButton
          pendingText="Restoring…"
          className="rounded-md px-2 py-1 text-xs text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
        >
          Restore
        </SubmitButton>
      </form>
      <ConfirmDelete
        label="Delete Forever"
        onConfirm={permanentDeleteBillingPeriod.bind(null, periodId, propertyId)}
        className="!px-2 !py-1 !text-xs"
      />
    </div>
  );
}

function PeriodsTable({
  propertyId,
  periods,
  tab,
}: {
  propertyId: number;
  periods: BillingPeriodRow[];
  tab: Tab;
}) {
  if (periods.length === 0) {
    const message =
      tab === "active" ? "No billing periods recorded yet." : tab === "archive" ? "No archived periods." : "Bin is empty.";
    return <p className="text-sm text-slate-500 dark:text-slate-400">{message}</p>;
  }

  return (
    <div className="overflow-x-auto -mx-5">
      <table className="w-full text-sm min-w-[600px]">
        <thead>
          <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <th className="px-5 py-2">Month</th>
            <th className="px-5 py-2">Total Bill</th>
            <th className="px-5 py-2">Total kWh</th>
            <th className="px-5 py-2">Payment</th>
            <th className="px-5 py-2" />
            <th className="px-5 py-2" />
          </tr>
        </thead>
        <tbody>
          {periods.map((period) => {
            const allPaid =
              period.billLines.length > 0 && period.billLines.every((l) => l.paymentStatus === "PAID");
            return (
              <tr key={period.id} className="border-t border-slate-100 dark:border-slate-700">
                <td className="px-5 py-3">
                  <Link
                    href={`/electricity/${propertyId}/periods/${period.id}`}
                    className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    {formatMonth(period.month)}
                  </Link>
                </td>
                <td className="px-5 py-3">{formatCurrency(centavosToPhp(period.totalBillCentavos))}</td>
                <td className="px-5 py-3">{period.totalKwh} kWh</td>
                <td className="px-5 py-3">
                  {allPaid ? (
                    <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-xs font-medium">
                      Fully paid
                    </span>
                  ) : (
                    <span className="rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-2.5 py-1 text-xs font-medium">
                      {period.billLines.filter((l) => l.paymentStatus === "PAID").length}/
                      {period.billLines.length} paid
                    </span>
                  )}
                </td>
                <td className="px-5 py-3">
                  <Link
                    href={`/electricity/${propertyId}/periods/${period.id}`}
                    className="text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    View →
                  </Link>
                </td>
                <td className="px-5 py-3 text-right">
                  <RowActions propertyId={propertyId} periodId={period.id} tab={tab} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default function BillingHistoryTabs({
  propertyId,
  active,
  archived,
  trashed,
}: {
  propertyId: number;
  active: BillingPeriodRow[];
  archived: BillingPeriodRow[];
  trashed: BillingPeriodRow[];
}) {
  const [tab, setTab] = useState<Tab>("active");

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Billing history</h2>
        {tab === "active" && (
          <Link
            href={`/electricity/${propertyId}/periods/new`}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-sm font-semibold text-white shadow-sm transition-colors whitespace-nowrap"
          >
            <span className="text-base leading-none">+</span> New billing period
          </Link>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700 mb-4">
        {(
          [
            ["active", "Active"],
            ["archive", `Archive (${archived.length})`],
            ["bin", `Bin (${trashed.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3 py-1.5 text-xs font-medium border-b-2 -mb-px transition-colors ${
              tab === key
                ? "border-indigo-500 text-indigo-600 dark:text-indigo-400"
                : "border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "active" && <PeriodsTable propertyId={propertyId} periods={active} tab="active" />}
      {tab === "archive" && <PeriodsTable propertyId={propertyId} periods={archived} tab="archive" />}
      {tab === "bin" && <PeriodsTable propertyId={propertyId} periods={trashed} tab="bin" />}
    </div>
  );
}
