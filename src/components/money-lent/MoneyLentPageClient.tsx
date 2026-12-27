"use client";

import { useMemo, useState } from "react";
import { formatCurrency, formatDate } from "@/lib/format";
import { restoreLoan, permanentDeleteLoan } from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import { StatCard, StatChip } from "@/components/StatCard";
import AddLoanModal from "./AddLoanModal";
import ConsolidationModal from "./ConsolidationModal";
import LoanTable from "./LoanTable";
import type { ActiveLoanDetail, ArchivedLoan, TrashedLoan } from "@/lib/queries";

type Stats = {
  totalActiveLoans: number;
  totalPrincipal: number;
  totalPrincipalWithInterest: number;
  totalRemainingBalance: number;
  dueThisMonth: number;
  dueNextMonth: number;
  totalInterestActive: number;
  totalInterestAll: number;
  activeLoansDetail: ActiveLoanDetail[];
};

type Tab = "active" | "archive" | "bin";
type Filter = "all" | "to_others" | "to_self";

export default function MoneyLentPageClient({
  stats,
  archivedLoans,
  trashedLoans,
}: {
  stats: Stats;
  archivedLoans: ArchivedLoan[];
  trashedLoans: TrashedLoan[];
}) {
  const [tab, setTab] = useState<Tab>("active");
  const [filter, setFilter] = useState<Filter>("all");
  const [consolidationMode, setConsolidationMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showConsolidationModal, setShowConsolidationModal] = useState(false);
  const [includeNoInterest, setIncludeNoInterest] = useState(true);

  function selectTab(next: Tab) {
    setTab(next);
    setConsolidationMode(false);
    setSelectedIds(new Set());
  }

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filteredLoans = useMemo(() => {
    if (filter === "all") return stats.activeLoansDetail;
    return stats.activeLoansDetail.filter((l) => l.loanType === filter);
  }, [stats.activeLoansDetail, filter]);

  const selectedLoans = stats.activeLoansDetail.filter((l) => selectedIds.has(l.id));

  const principalValue = includeNoInterest ? stats.totalPrincipal : stats.totalPrincipalWithInterest;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Money Lent</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track loans you&apos;ve given to others or to yourself.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {tab === "active" && (
            <button
              type="button"
              onClick={() => {
                setConsolidationMode((v) => !v);
                setSelectedIds(new Set());
              }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
                consolidationMode
                  ? "bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100"
                  : "border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {consolidationMode ? "Cancel Consolidate" : "Consolidate Loans"}
            </button>
          )}
          <AddLoanModal />
        </div>
      </div>

      {consolidationMode && selectedIds.size >= 2 && (
        <div className="flex items-center justify-between rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/30 px-4 py-3">
          <span className="text-sm font-medium text-indigo-800 dark:text-indigo-200">
            {selectedIds.size} loans selected
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => setShowConsolidationModal(true)}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 text-sm font-semibold text-white transition-colors"
            >
              Consolidate
            </button>
          </div>
        </div>
      )}

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
        {(
          [
            ["active", "Active"],
            ["archive", `Archive (${archivedLoans.length})`],
            ["bin", `Bin (${trashedLoans.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => selectTab(key)}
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

      {tab === "active" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              label="Total Money Lent"
              value={formatCurrency(principalValue)}
              accent="indigo"
              sub={
                <label className="mt-2 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={includeNoInterest}
                    onChange={(e) => setIncludeNoInterest(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                  />
                  Include no-interest loans
                </label>
              }
            />
            <StatCard label="Active Loans" value={String(stats.totalActiveLoans)} accent="emerald" />
            <StatCard
              label="Remaining Balance"
              value={formatCurrency(stats.totalRemainingBalance)}
              accent="amber"
            />
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatChip label="Due This Month" value={String(stats.dueThisMonth)} accent="rose" />
            <StatChip label="Due Next Month" value={String(stats.dueNextMonth)} accent="amber" />
            <StatChip label="Interest Collected" value={formatCurrency(stats.totalInterestActive)} accent="sky" />
            <StatChip label="Total Interest" value={formatCurrency(stats.totalInterestAll)} accent="violet" />
          </div>

          <div className="flex gap-2">
            {(
              [
                ["all", "All"],
                ["to_others", "To Others"],
                ["to_self", "To Self"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  filter === key
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <LoanTable
            loans={filteredLoans}
            consolidationMode={consolidationMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />
        </>
      )}

      {tab === "archive" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {archivedLoans.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400 sm:col-span-2">
              No archived loans.
            </div>
          )}
          {archivedLoans.map((loan) => {
            const interestCollected = loan.transactions.reduce((sum, t) => sum + t.amount, 0);
            return (
              <div
                key={loan.id}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">{loan.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {loan.status === "completed" ? "Completed" : "Archived"} ·{" "}
                      {formatDate(loan.updatedAt)}
                    </p>
                  </div>
                  <form action={restoreLoan.bind(null, loan.id)}>
                    <SubmitButton
                      pendingText="Restoring…"
                      className="rounded-lg border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                    >
                      Restore
                    </SubmitButton>
                  </form>
                </div>
                <div className="mt-3 flex gap-6 text-sm">
                  <div>
                    <span className="block text-xs text-slate-400">Principal</span>
                    {formatCurrency(loan.principal)}
                  </div>
                  <div>
                    <span className="block text-xs text-slate-400">Interest Collected</span>
                    {formatCurrency(interestCollected)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === "bin" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {trashedLoans.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400 sm:col-span-2">
              Bin is empty.
            </div>
          )}
          {trashedLoans.map((loan) => (
            <div
              key={loan.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{loan.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Trashed · {formatDate(loan.updatedAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <form action={restoreLoan.bind(null, loan.id)}>
                    <SubmitButton
                      pendingText="Restoring…"
                      className="rounded-lg border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                    >
                      Restore
                    </SubmitButton>
                  </form>
                  <ConfirmDelete
                    label="Delete Forever"
                    onConfirm={() => permanentDeleteLoan(loan.id)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showConsolidationModal && (
        <ConsolidationModal
          selected={selectedLoans}
          selectedIds={Array.from(selectedIds)}
          onClose={() => setShowConsolidationModal(false)}
        />
      )}
    </div>
  );
}
