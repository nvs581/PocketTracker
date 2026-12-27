"use client";

import { useState } from "react";
import Link from "next/link";
import { formatCurrency, formatDate } from "@/lib/format";
import LoanDetailsModal from "./LoanDetailsModal";
import type { ActiveLoanDetail } from "@/lib/queries";

export function DueBadge({ status }: { status: ActiveLoanDetail["dueStatus"] }) {
  if (!status) return <span className="text-slate-400">—</span>;
  const styles: Record<string, string> = {
    "this-month": "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
    "next-month": "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    later: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  };
  const text: Record<string, string> = {
    "this-month": "This Month",
    "next-month": "Next Month",
    later: "Later",
  };
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${styles[status]}`}>
      {text[status]}
    </span>
  );
}

export function PaymentBadge({ type }: { type: string }) {
  const styles: Record<string, string> = {
    principal_payment: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
    interest_payment: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
    additional_principal: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
  };
  const text: Record<string, string> = {
    principal_payment: "Principal",
    interest_payment: "Interest",
    additional_principal: "Added",
  };
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${styles[type] ?? ""}`}>
      {text[type] ?? type}
    </span>
  );
}

export default function LoanTable({
  loans,
  consolidationMode,
  selectedIds,
  onToggleSelect,
}: {
  loans: ActiveLoanDetail[];
  consolidationMode: boolean;
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
}) {
  const [detailsId, setDetailsId] = useState<number | null>(null);
  const detailsLoan = loans.find((l) => l.id === detailsId) ?? null;

  if (loans.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400">
        No loans yet.
      </div>
    );
  }

  return (
    <>
      {/* Mobile */}
      <div className="sm:hidden space-y-3">
        {loans.map((loan) => (
          <div
            key={loan.id}
            className={`rounded-xl border p-4 ${
              consolidationMode && selectedIds.has(loan.id)
                ? "border-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                {consolidationMode && (
                  <input
                    type="checkbox"
                    checked={selectedIds.has(loan.id)}
                    onChange={() => onToggleSelect(loan.id)}
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                  />
                )}
                <Link href={`/money-lent/${loan.id}`} className="font-semibold text-slate-900 dark:text-white hover:underline">
                  {loan.name}
                </Link>
              </div>
              <DueBadge status={loan.dueStatus} />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {loan.middleman ? `via ${loan.middleman}` : "Direct borrower"} · {formatDate(loan.createdAt)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
              <Field label="Principal" value={formatCurrency(loan.principal)} />
              <Field label="Balance" value={formatCurrency(loan.remainingBalance)} />
              <Field label="Rate" value={loan.interestRate > 0 ? `${loan.interestRate}%` : "No interest"} />
              <Field label="Mo. Interest" value={loan.interestRate > 0 ? formatCurrency(loan.monthlyInterest) : "—"} />
              <Field label="Earned" value={formatCurrency(loan.interestEarned)} />
              <Field
                label="Last"
                value={loan.lastPayment ? formatCurrency(loan.lastPayment.amount) : "—"}
              />
            </div>
          </div>
        ))}
      </div>

      {/* Desktop */}
      <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {consolidationMode && <th className="px-3 py-3 w-8"></th>}
              <th className="px-3 py-3">Borrower</th>
              <th className="px-3 py-3">Date</th>
              <th className="px-3 py-3 text-right">Principal</th>
              <th className="px-3 py-3 text-right">Mo. Interest</th>
              <th className="px-3 py-3">Next Payment</th>
              <th className="px-3 py-3">Due</th>
              <th className="px-3 py-3 text-right">Details</th>
            </tr>
          </thead>
          <tbody>
            {loans.map((loan) => (
              <tr
                key={loan.id}
                className={`border-b border-slate-100 dark:border-slate-700/50 last:border-0 ${
                  consolidationMode && selectedIds.has(loan.id)
                    ? "bg-indigo-50 dark:bg-indigo-900/20"
                    : "hover:bg-slate-50 dark:hover:bg-slate-700/30"
                }`}
              >
                {consolidationMode && (
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(loan.id)}
                      onChange={() => onToggleSelect(loan.id)}
                      className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                    />
                  </td>
                )}
                <td className="px-3 py-3">
                  <Link href={`/money-lent/${loan.id}`} className="font-medium text-slate-900 dark:text-white hover:underline">
                    {loan.name}
                  </Link>
                  {loan.middleman && (
                    <span className="block text-xs text-slate-400">via {loan.middleman}</span>
                  )}
                </td>
                <td className="px-3 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                  {formatDate(loan.createdAt)}
                </td>
                <td className="px-3 py-3 text-right whitespace-nowrap">{formatCurrency(loan.principal)}</td>
                <td className="px-3 py-3 text-right whitespace-nowrap">
                  {loan.interestRate > 0 ? formatCurrency(loan.monthlyInterest) : "—"}
                </td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {loan.interestRate > 0 ? (
                    <>
                      {formatCurrency(loan.monthlyInterest)}
                      <span className="block text-xs text-slate-400">{formatDate(loan.nextPayment.date)}</span>
                    </>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-3">
                  <DueBadge status={loan.dueStatus} />
                </td>
                <td className="px-3 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => setDetailsId(loan.id)}
                    className="rounded-md px-2 py-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 transition-colors"
                  >
                    Details →
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {detailsLoan && <LoanDetailsModal loan={detailsLoan} onClose={() => setDetailsId(null)} />}
    </>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="block text-xs text-slate-400">{label}</span>
      <span className="text-slate-700 dark:text-slate-200">{value}</span>
    </div>
  );
}
