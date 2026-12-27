"use client";

import { formatCurrency, formatDate } from "@/lib/format";
import { setLoanType, toggleFromBalance } from "@/lib/actions";
import SubmitButton from "@/components/SubmitButton";
import { DueBadge, PaymentBadge } from "./LoanTable";
import type { ActiveLoanDetail } from "@/lib/queries";

export default function LoanDetailsModal({
  loan,
  onClose,
}: {
  loan: ActiveLoanDetail;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{loan.name}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Full loan details</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl leading-none"
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <table className="w-full text-sm">
            <tbody>
              <Row label="Borrower">
                <span className="font-medium text-slate-900 dark:text-white">{loan.name}</span>
                {loan.middleman && (
                  <span className="block text-xs text-slate-400">via {loan.middleman}</span>
                )}
              </Row>
              <Row label="Funds">
                {loan.fromBalance ? (
                  <span className="inline-block rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300 px-2 py-0.5 text-xs font-medium">
                    Balance
                  </span>
                ) : (
                  <span className="text-slate-300 dark:text-slate-600">—</span>
                )}
              </Row>
              <Row label="Date">
                <span className="text-slate-500 dark:text-slate-400">{formatDate(loan.createdAt)}</span>
              </Row>
              <Row label="Principal">{formatCurrency(loan.principal)}</Row>
              <Row label="Balance">
                <span className="font-medium">{formatCurrency(loan.remainingBalance)}</span>
              </Row>
              <Row label="Rate">
                {loan.interestRate > 0 ? (
                  `${loan.interestRate}%`
                ) : (
                  <span className="inline-block rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 text-xs">
                    No interest
                  </span>
                )}
              </Row>
              <Row label="Mo. Interest">
                {loan.interestRate > 0 ? formatCurrency(loan.monthlyInterest) : "—"}
              </Row>
              <Row label="Next Payment">
                {loan.interestRate > 0 ? (
                  <>
                    {formatCurrency(loan.monthlyInterest)}
                    <span className="block text-xs text-slate-400">{formatDate(loan.nextPayment.date)}</span>
                  </>
                ) : (
                  "—"
                )}
              </Row>
              <Row label="Due">
                <DueBadge status={loan.dueStatus} />
              </Row>
              <Row label="Earned">{formatCurrency(loan.interestEarned)}</Row>
              <Row label="Last Payment">
                {loan.lastPayment ? (
                  <>
                    <PaymentBadge type={loan.lastPayment.type} />
                    <span className="block text-xs text-slate-400 mt-0.5">
                      {formatCurrency(loan.lastPayment.amount)} · {formatDate(loan.lastPayment.date)}
                    </span>
                  </>
                ) : (
                  <span className="text-slate-300 dark:text-slate-600">—</span>
                )}
              </Row>
              <Row label="Actions" last>
                <div className="flex gap-1">
                  <form action={setLoanType.bind(null, loan.id, loan.loanType === "to_others" ? "to_self" : "to_others")}>
                    <SubmitButton
                      title={loan.loanType === "to_others" ? "Mark as Self" : "Mark as Others"}
                      className="rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      {loan.loanType === "to_others" ? "→ Self" : "→ Others"}
                    </SubmitButton>
                  </form>
                  <form action={toggleFromBalance.bind(null, loan.id)}>
                    <SubmitButton
                      title={loan.fromBalance ? "Unlink from balance" : "Mark from balance"}
                      className="rounded-md px-2 py-1 text-xs text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      {loan.fromBalance ? "Unlink" : "Balance"}
                    </SubmitButton>
                  </form>
                </div>
              </Row>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  last = false,
  children,
}: {
  label: string;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <tr className={last ? "" : "border-b border-slate-100 dark:border-slate-700/50"}>
      <td className="w-40 px-3 py-2.5 align-top text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/40">
        {label}
      </td>
      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-200">{children}</td>
    </tr>
  );
}
