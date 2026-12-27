"use client";

import { useState } from "react";
import { StatCard } from "@/components/StatCard";
import { formatCurrency, formatDate } from "@/lib/format";
import { restoreSalaryRecord, permanentDeleteSalaryRecord } from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import AddSalaryRecordModal from "./AddSalaryRecordModal";
import SalaryRecordList from "./SalaryRecordList";
import RecurringDefaultsModal from "./RecurringDefaultsModal";
import GovContributionsTab from "./GovContributionsTab";
import FreelancerTaxTab from "./FreelancerTaxTab";
import BudgetTrackerTab from "./BudgetTrackerTab";
import type {
  ArchivedSalaryRecord,
  IncomeSourceWithRelations,
  SalaryRecordWithAllocations,
  TrashedSalaryRecord,
} from "@/lib/queries";
import type { SavingsGoal, SubscriptionDefault } from "@/generated/prisma/client";

type Settings = {
  freelanceSalaryType: string;
  billsSalaryType: string;
  savingsSalaryType: string;
  freelanceSss: string;
  freelancePhilhealth: string;
  freelancePagibig: string;
  freelanceTaxType: string;
  freelanceTaxAmount: string;
  freelanceTaxDeclaredSalary: string;
  freelancePaymentMethod: string;
};

type LoanOption = { id: number; name: string; remainingBalance: number };

type Tab = "active" | "archive" | "bin" | "tools";
type ToolSection = "gov" | "freelancer" | "budget";

export default function SalaryPageClient({
  activeRecords,
  archivedRecords,
  trashedRecords,
  loans,
  settings,
  subscriptions,
  goals,
  incomeSources,
}: {
  activeRecords: SalaryRecordWithAllocations[];
  archivedRecords: ArchivedSalaryRecord[];
  trashedRecords: TrashedSalaryRecord[];
  loans: LoanOption[];
  settings: Settings;
  subscriptions: SubscriptionDefault[];
  goals: SavingsGoal[];
  incomeSources: IncomeSourceWithRelations[];
}) {
  const [tab, setTab] = useState<Tab>("active");
  const [toolSection, setToolSection] = useState<ToolSection>("gov");
  const [showDefaults, setShowDefaults] = useState(false);

  const totalReceived = activeRecords.reduce((sum, r) => sum + r.amount, 0);
  const totalAllocated = activeRecords.reduce(
    (sum, r) => sum + r.allocations.reduce((s, a) => s + a.amount, 0),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Salary</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Income, government contributions, and freelancer tax.
          </p>
        </div>
        {tab === "active" && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDefaults(true)}
              className="rounded-lg border border-slate-300 dark:border-slate-600 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              Defaults
            </button>
            <AddSalaryRecordModal />
          </div>
        )}
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700 overflow-x-auto">
        {(
          [
            ["active", "Active"],
            ["archive", `Archive (${archivedRecords.length})`],
            ["bin", `Bin (${trashedRecords.length})`],
            ["tools", "Tools"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap transition-colors ${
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
            <StatCard label="Records" value={String(activeRecords.length)} accent="indigo" />
            <StatCard label="Total Received" value={formatCurrency(totalReceived)} accent="emerald" />
            <StatCard label="Total Allocated" value={formatCurrency(totalAllocated)} accent="violet" />
          </div>

          <SalaryRecordList records={activeRecords} loans={loans} />
        </>
      )}

      {tab === "archive" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {archivedRecords.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400 sm:col-span-2">
              No archived records.
            </div>
          )}
          {archivedRecords.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(r.amount)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(r.month)}</p>
                </div>
                <form action={restoreSalaryRecord.bind(null, r.id)}>
                  <SubmitButton
                    pendingText="Restoring…"
                    className="rounded-lg border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                  >
                    Restore
                  </SubmitButton>
                </form>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "bin" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {trashedRecords.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-400 sm:col-span-2">
              Bin is empty.
            </div>
          )}
          {trashedRecords.map((r) => (
            <div
              key={r.id}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900 dark:text-white">{formatCurrency(r.amount)}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Trashed · {formatDate(r.month)}</p>
                </div>
                <div className="flex gap-2">
                  <form action={restoreSalaryRecord.bind(null, r.id)}>
                    <SubmitButton
                      pendingText="Restoring…"
                      className="rounded-lg border border-amber-300 dark:border-amber-700 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
                    >
                      Restore
                    </SubmitButton>
                  </form>
                  <ConfirmDelete
                    label="Delete Forever"
                    onConfirm={() => permanentDeleteSalaryRecord(r.id)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "tools" && (
        <div className="space-y-6">
          <div className="flex gap-2">
            {(
              [
                ["gov", "Gov't Contributions"],
                ["freelancer", "Freelancer Tax"],
                ["budget", "Budget Tracker"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setToolSection(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  toolSection === key
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {toolSection === "gov" && <GovContributionsTab />}
          {toolSection === "freelancer" && <FreelancerTaxTab />}
          {toolSection === "budget" && <BudgetTrackerTab sources={incomeSources} />}
        </div>
      )}

      {showDefaults && (
        <RecurringDefaultsModal
          settings={settings}
          subscriptions={subscriptions}
          goals={goals}
          onClose={() => setShowDefaults(false)}
        />
      )}
    </div>
  );
}
