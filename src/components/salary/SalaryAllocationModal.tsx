"use client";

import { useState, useTransition } from "react";
import { createSalaryAllocation, deleteSalaryAllocation, deleteSalaryRecord } from "@/lib/actions";
import { formatCurrency, formatDate } from "@/lib/format";
import ConfirmDelete from "@/components/ConfirmDelete";
import InfoTooltip from "@/components/InfoTooltip";
import Spinner from "@/components/Spinner";
import type { SalaryRecordWithAllocations } from "@/lib/queries";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs text-slate-500 dark:text-slate-400 mb-1";

const CATEGORIES = ["Savings", "Loan", "Internet", "Electricity", "Allowance", "Others"];
const PROVIDERS = ["BPI", "MariBank", "BPI Banko", "GCash", "Others"];

type LoanOption = { id: number; name: string; remainingBalance: number };
type Allocation = SalaryRecordWithAllocations["allocations"][number];
type Panel = "list" | "add" | "detail";

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className="text-right text-slate-900 dark:text-white">{value}</span>
    </div>
  );
}

export default function SalaryAllocationModal({
  record,
  loans,
  onClose,
}: {
  record: SalaryRecordWithAllocations;
  loans: LoanOption[];
  onClose: () => void;
}) {
  const [panel, setPanel] = useState<Panel>("list");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [selectedAllocationId, setSelectedAllocationId] = useState<number | null>(null);
  const [category, setCategory] = useState("Savings");
  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Physical" | "Online">("Physical");
  const [provider, setProvider] = useState("BPI");
  const [deductFromLoan, setDeductFromLoan] = useState(false);
  const [pending, startTransition] = useTransition();

  const allocatedTotal = record.allocations.reduce((sum, a) => sum + a.amount, 0);
  const remainingForAllowance = record.amount - allocatedTotal;

  function handleCategoryChange(next: string) {
    if (next === "Allowance") {
      setAmount(String(remainingForAllowance));
      setDestination("Cash");
    } else if (category === "Allowance") {
      setAmount("");
      setDestination("");
    }
    setCategory(next);
  }
  const filteredAllocations =
    categoryFilter === "All"
      ? record.allocations
      : record.allocations.filter((a) => a.category === categoryFilter);
  const selectedAllocation: Allocation | null =
    record.allocations.find((a) => a.id === selectedAllocationId) ?? null;

  function openDetail(id: number) {
    setSelectedAllocationId(id);
    setPanel("detail");
  }

  function handleAdd(formData: FormData) {
    startTransition(async () => {
      await createSalaryAllocation(record.id, formData);
      setPanel("list");
      setCategory("Savings");
      setAmount("");
      setDestination("");
      setPaymentMethod("Physical");
      setProvider("BPI");
      setDeductFromLoan(false);
    });
  }

  function handleRemove(id: number) {
    startTransition(async () => {
      await deleteSalaryAllocation(id);
      setSelectedAllocationId(null);
      setPanel("list");
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-6 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between mb-1">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
              {record.salaryType === "employed" ? "PH Employer" : "Freelance"} ·{" "}
              {formatCurrency(record.amount)}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {formatDate(record.month)}
              {record.period ? ` · ${record.period === "second" ? "2nd Half" : "1st Half"}` : ""}
            </p>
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

        <div className="mt-3 mb-4 flex items-center justify-between rounded-lg bg-slate-50 dark:bg-slate-900/40 px-3 py-2 text-sm">
          <span className="text-slate-600 dark:text-slate-300">Allocated</span>
          <span className="font-semibold text-slate-900 dark:text-white">
            {formatCurrency(allocatedTotal)} / {formatCurrency(record.amount)}
          </span>
        </div>

        {panel === "list" && (
          <>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Allocations</h3>
              <button
                type="button"
                onClick={() => setPanel("add")}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                + Add Allocation
              </button>
            </div>

            {record.allocations.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {(["All", ...CATEGORIES] as const).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategoryFilter(c)}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                      categoryFilter === c
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}

            {record.allocations.length === 0 ? (
              <p className="text-sm text-slate-400">No allocations yet.</p>
            ) : filteredAllocations.length === 0 ? (
              <p className="text-sm text-slate-400">No allocations in this category.</p>
            ) : (
              <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
                {filteredAllocations.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => openDetail(a.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm text-slate-800 dark:text-slate-100 truncate">
                        {a.customCategory || a.category}
                        {a.loanId && (
                          <span className="ml-1.5 inline-block rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300 px-1.5 py-0.5 text-[10px] font-medium align-middle">
                            Loan
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {a.destination || a.notes || formatDate(a.date)}
                      </p>
                    </div>
                    <span className="text-sm font-medium text-slate-900 dark:text-white shrink-0">
                      {formatCurrency(a.amount)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}

        {panel === "detail" && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <button
                type="button"
                onClick={() => setPanel("list")}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                ← Back
              </button>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Allocation Details
              </h3>
              <span className="w-10" aria-hidden="true" />
            </div>

            {selectedAllocation ? (
              <>
                <div className="rounded-lg border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700 px-3">
                  <DetailRow
                    label="Category"
                    value={
                      <>
                        {selectedAllocation.customCategory || selectedAllocation.category}
                        {selectedAllocation.loanId && (
                          <span className="ml-1.5 inline-block rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300 px-1.5 py-0.5 text-[10px] font-medium align-middle">
                            Loan
                          </span>
                        )}
                      </>
                    }
                  />
                  <DetailRow label="Amount" value={formatCurrency(selectedAllocation.amount)} />
                  <DetailRow label="Destination" value={selectedAllocation.destination || "—"} />
                  <DetailRow
                    label="Sent Via"
                    value={
                      selectedAllocation.paymentMethod === "Online"
                        ? `Online · ${selectedAllocation.onlineProvider || "—"}`
                        : "Physical"
                    }
                  />
                  <DetailRow label="Date" value={formatDate(selectedAllocation.date)} />
                  <div className="py-2">
                    <span className="block text-sm text-slate-500 dark:text-slate-400 mb-1">Notes</span>
                    <p className="text-sm text-slate-900 dark:text-white whitespace-pre-wrap break-words">
                      {selectedAllocation.notes || "—"}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end mt-4">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => handleRemove(selectedAllocation.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-sm font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60 transition-colors"
                  >
                    {pending && <Spinner className="h-3.5 w-3.5" />}
                    {pending ? "Removing…" : "Remove"}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-400">This allocation no longer exists.</p>
            )}
          </div>
        )}

        {panel === "add" && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <button
                type="button"
                onClick={() => setPanel("list")}
                className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                ← Back
              </button>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Add Allocation
              </h3>
              <span className="w-10" aria-hidden="true" />
            </div>

            <form action={handleAdd} className="space-y-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    name="category"
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className={inputClass}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelClass}>Amount</label>
                  <input
                    type="number"
                    name="amount"
                    step="0.01"
                    required
                    readOnly={category === "Allowance"}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`${inputClass} ${category === "Allowance" ? "opacity-70 cursor-not-allowed" : ""}`}
                  />
                </div>
              </div>

              {category === "Others" && (
                <div>
                  <label className={labelClass}>Custom Category</label>
                  <input name="customCategory" className={inputClass} />
                </div>
              )}

              <div>
                <label className={labelClass}>Destination</label>
                <input
                  name="destination"
                  placeholder="e.g. Emergency Fund"
                  readOnly={category === "Allowance"}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className={`${inputClass} ${category === "Allowance" ? "opacity-70 cursor-not-allowed" : ""}`}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {category !== "Allowance" && (
                  <>
                    <div>
                      <label className={labelClass}>Sent Via</label>
                      <select
                        name="paymentMethod"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as "Physical" | "Online")}
                        className={inputClass}
                      >
                        <option value="Physical">Physical</option>
                        <option value="Online">Online</option>
                      </select>
                    </div>
                    {paymentMethod === "Online" && (
                      <div>
                        <label className={labelClass}>Provider</label>
                        <select
                          name="onlineProviderChoice"
                          value={provider}
                          onChange={(e) => setProvider(e.target.value)}
                          className={inputClass}
                        >
                          {PROVIDERS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                )}
                <div>
                  <label className={labelClass}>Date</label>
                  <input type="date" name="date" className={inputClass} />
                </div>
              </div>

              {category !== "Allowance" && paymentMethod === "Online" && provider === "Others" && (
                <div>
                  <label className={labelClass}>Provider Name</label>
                  <input name="onlineProviderOther" required className={inputClass} />
                </div>
              )}

              <div>
                <label className={`${labelClass} flex items-center`}>
                  Notes
                  <InfoTooltip text="Write where this allocation went — you'll want this context when reviewing the record later." />
                </label>
                <input name="notes" required className={inputClass} />
              </div>

              {loans.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-700 pt-3">
                  <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={deductFromLoan}
                      onChange={(e) => setDeductFromLoan(e.target.checked)}
                      className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
                    />
                    Deduct from my own loan
                  </label>
                  <input type="hidden" name="deductFromLoan" value={deductFromLoan ? "true" : "false"} />
                  {deductFromLoan && (
                    <select name="linkedLoanId" required className={inputClass}>
                      {loans.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name} — {formatCurrency(l.remainingBalance)} left
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={pending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                >
                  {pending && <Spinner className="h-3.5 w-3.5" />}
                  {pending ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-700 flex justify-end">
          <ConfirmDelete
            label="Delete Record"
            onConfirm={async () => {
              await deleteSalaryRecord(record.id);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
