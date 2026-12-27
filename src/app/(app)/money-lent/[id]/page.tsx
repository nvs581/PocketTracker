import Link from "next/link";
import { notFound } from "next/navigation";
import { getLoanDetail } from "@/lib/queries";
import { verifySession } from "@/lib/dal";
import { formatCurrency, formatDate } from "@/lib/format";
import {
  completeLoan,
  restoreLoan,
  archiveLoan,
  trashLoan,
  permanentDeleteLoan,
  toggleFromBalance,
  setLoanType,
  addTransaction,
  addPrincipal,
  deleteTransaction,
} from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import UnconsolidateButton from "@/components/UnconsolidateButton";

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  completed: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  archived: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
  trashed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
};

const PAYMENT_STYLES: Record<string, string> = {
  principal_payment: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  interest_payment: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  additional_principal: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
};

const PAYMENT_LABELS: Record<string, string> = {
  principal_payment: "Principal",
  interest_payment: "Interest",
  additional_principal: "Added",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";
const btn =
  "rounded-lg px-3 py-1.5 text-sm font-medium border transition-colors";

export default async function LoanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const loanId = Number(id);
  const { userId } = await verifySession();
  const detail = await getLoanDetail(loanId, userId);
  if (!detail) notFound();

  const { loan, monthlyInterest, principalPaid, interestCollected, consolidationBreakdown, canUnconsolidate, isConsolidated, visibleTransactions } =
    detail;

  return (
    <div className="space-y-6">
      <Link
        href="/money-lent"
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        ← Back to Money Lent
      </Link>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 flex items-center justify-center font-semibold text-lg">
            {loan.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">{loan.name}</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {loan.middleman ? `via ${loan.middleman}` : "Direct borrower"} · Borrowed{" "}
              {formatDate(loan.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLES[loan.status]}`}>
            {loan.status.charAt(0).toUpperCase() + loan.status.slice(1)}
          </span>
          <span className="rounded-full px-3 py-1 text-xs font-medium bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
            {loan.loanType === "to_self" ? "Loaned to Self" : "Loaned to Others"}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Tile label="Principal" value={formatCurrency(loan.principal)} />
        <Tile label="Remaining Balance" value={formatCurrency(loan.remainingBalance)} />
        <Tile label="Interest Rate" value={loan.interestRate > 0 ? `${loan.interestRate}%` : "No interest"} />
        <Tile label="Monthly Interest" value={loan.interestRate > 0 ? formatCurrency(monthlyInterest) : "—"} />
      </div>

      {consolidationBreakdown && (
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/20 p-4">
            <span className="block text-xs text-amber-600 dark:text-amber-400 mb-1">From Balance (Funds)</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatCurrency(consolidationBreakdown.fromBalance)}
            </span>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-4">
            <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">Outside Funds</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {formatCurrency(consolidationBreakdown.outsideFunds)}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {loan.status === "active" && (
          <>
            <form action={setLoanType.bind(null, loan.id, loan.loanType === "to_others" ? "to_self" : "to_others")}>
              <SubmitButton className={`${btn} border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700`}>
                Mark as {loan.loanType === "to_others" ? "Self" : "Others"}
              </SubmitButton>
            </form>
            <form action={toggleFromBalance.bind(null, loan.id)}>
              <SubmitButton className={`${btn} border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700`}>
                {loan.fromBalance ? "Unlink from balance" : "From balance"}
              </SubmitButton>
            </form>
            <form action={completeLoan.bind(null, loan.id)}>
              <SubmitButton
                pendingText="Completing…"
                className={`${btn} border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30`}
              >
                Mark as Completed
              </SubmitButton>
            </form>
            <form action={archiveLoan.bind(null, loan.id)}>
              <SubmitButton
                pendingText="Archiving…"
                className={`${btn} border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30`}
              >
                Archive
              </SubmitButton>
            </form>
            {isConsolidated && <UnconsolidateButton loanId={loan.id} canUnconsolidate={canUnconsolidate} />}
            <ConfirmDelete label="Delete" onConfirm={trashLoan.bind(null, loan.id)} />
          </>
        )}
        {(loan.status === "completed" || loan.status === "archived") && (
          <>
            <form action={restoreLoan.bind(null, loan.id)}>
              <SubmitButton
                pendingText="Restoring…"
                className={`${btn} border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30`}
              >
                Restore to Active
              </SubmitButton>
            </form>
            <ConfirmDelete label="Delete" onConfirm={trashLoan.bind(null, loan.id)} />
          </>
        )}
        {loan.status === "trashed" && (
          <>
            <form action={restoreLoan.bind(null, loan.id)}>
              <SubmitButton
                pendingText="Restoring…"
                className={`${btn} border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30`}
              >
                Restore
              </SubmitButton>
            </form>
            <ConfirmDelete label="Delete Permanently" onConfirm={permanentDeleteLoan.bind(null, loan.id)} />
          </>
        )}
      </div>

      {loan.status === "active" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800 dark:text-slate-100">
              Record Payment / Interest
            </summary>
            <form action={addTransaction.bind(null, loan.id)} className="mt-4 grid grid-cols-1 gap-3">
              <div>
                <label className={labelClass}>Type</label>
                <select name="type" className={inputClass}>
                  <option value="principal_payment">Principal Payment</option>
                  <option value="interest_payment">Interest Payment</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Amount</label>
                <input type="number" name="amount" step="0.01" required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Notes</label>
                <input type="text" name="notes" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Date</label>
                <input type="date" name="date" className={inputClass} />
              </div>
              <SubmitButton
                pendingText="Recording…"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-sm font-semibold text-white transition-colors"
              >
                Record
              </SubmitButton>
            </form>
          </details>

          <details className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800 dark:text-slate-100">
              Add Principal
            </summary>
            <form action={addPrincipal.bind(null, loan.id)} className="mt-4 grid grid-cols-1 gap-3">
              <div>
                <label className={labelClass}>Amount</label>
                <input type="number" name="amount" step="0.01" required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Notes</label>
                <input type="text" name="notes" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Date</label>
                <input type="date" name="date" className={inputClass} />
              </div>
              <SubmitButton
                pendingText="Adding…"
                className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 text-sm font-semibold text-white transition-colors"
              >
                Add Principal
              </SubmitButton>
            </form>
          </details>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Payment History</h2>
          <div className="flex gap-4 text-xs text-slate-500 dark:text-slate-400">
            <span>Principal paid: {formatCurrency(principalPaid)}</span>
            <span>Interest collected: {formatCurrency(interestCollected)}</span>
          </div>
        </div>
        {visibleTransactions.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-400">No transactions yet.</p>
        ) : (
          <>
            <div className="sm:hidden divide-y divide-slate-100 dark:divide-slate-700/50">
              {visibleTransactions.map((t) => (
                <div key={t.id} className="p-4 flex items-start justify-between gap-2">
                  <div>
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${PAYMENT_STYLES[t.type] ?? ""}`}>
                      {PAYMENT_LABELS[t.type] ?? t.type}
                    </span>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100 mt-1">
                      {formatCurrency(t.amount)}
                    </p>
                    <p className="text-xs text-slate-400">{formatDate(t.transactionDate)}</p>
                    {t.notes && <p className="text-xs text-slate-500 mt-1">{t.notes}</p>}
                  </div>
                  <ConfirmDelete label="Delete" onConfirm={deleteTransaction.bind(null, t.id, loan.id)} />
                </div>
              ))}
            </div>
            <table className="hidden sm:table min-w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Notes</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleTransactions.map((t) => (
                  <tr key={t.id} className="border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                    <td className="px-4 py-3 whitespace-nowrap text-slate-500 dark:text-slate-400">
                      {formatDate(t.transactionDate)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${PAYMENT_STYLES[t.type] ?? ""}`}>
                        {PAYMENT_LABELS[t.type] ?? t.type}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-medium">{formatCurrency(t.amount)}</td>
                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{t.notes ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      <ConfirmDelete label="Delete" onConfirm={deleteTransaction.bind(null, t.id, loan.id)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 dark:bg-slate-700/50 p-4">
      <span className="block text-xs text-slate-500 dark:text-slate-400 mb-1">{label}</span>
      <span className="text-lg font-bold text-slate-900 dark:text-white">{value}</span>
    </div>
  );
}
