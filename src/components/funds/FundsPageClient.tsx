"use client";

import { useState } from "react";
import { StatCard } from "@/components/StatCard";
import { formatCurrency } from "@/lib/format";
import AddExpenseModal from "./AddExpenseModal";
import BankBalancesCard from "./BankBalancesCard";
import ExpenseTable from "./ExpenseTable";
import SavingsLedgerTab from "./SavingsLedgerTab";
import type { ExpenseRow, SavingsFundWithRelations } from "@/lib/queries";
import type { BankBalance } from "@/generated/prisma/client";

type Tab = "expenses" | "archive" | "bin" | "ledger";

export default function FundsPageClient({
  activeExpenses,
  archivedExpenses,
  trashedExpenses,
  banks,
  funds,
}: {
  activeExpenses: ExpenseRow[];
  archivedExpenses: ExpenseRow[];
  trashedExpenses: ExpenseRow[];
  banks: BankBalance[];
  funds: SavingsFundWithRelations[];
}) {
  const [tab, setTab] = useState<Tab>("expenses");

  const totalExpenses = activeExpenses.reduce((sum, e) => sum + e.amount, 0);
  const totalInBanks = banks.reduce((sum, b) => sum + b.amount, 0);
  const supposedBalance = totalInBanks + totalExpenses;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Funds</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Expenses, bank balances, and savings goals.
          </p>
        </div>
        {tab === "expenses" && <AddExpenseModal />}
      </div>

      <div className="flex gap-1 border-b border-slate-200 dark:border-slate-700">
        {(
          [
            ["expenses", "Expenses"],
            ["archive", `Archive (${archivedExpenses.length})`],
            ["bin", `Bin (${trashedExpenses.length})`],
            ["ledger", "Savings Ledger"],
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

      {tab === "expenses" && (
        <>
          <BankBalancesCard banks={banks} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard label="Supposed Balance" value={formatCurrency(supposedBalance)} accent="indigo" />
            <StatCard label="Total Expenses" value={formatCurrency(totalExpenses)} accent="rose" />
            <StatCard label="In Banks" value={formatCurrency(totalInBanks)} accent="emerald" />
          </div>

          <ExpenseTable expenses={activeExpenses} tab="active" />
        </>
      )}

      {tab === "archive" && <ExpenseTable expenses={archivedExpenses} tab="archive" />}
      {tab === "bin" && <ExpenseTable expenses={trashedExpenses} tab="bin" />}
      {tab === "ledger" && <SavingsLedgerTab funds={funds} />}
    </div>
  );
}
