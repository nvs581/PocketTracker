"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "./funds-demo.css";
import { usePagination, V3Pagination } from "./V3Pagination";
import InfoTip from "./InfoTip";
import { useV2Dialog } from "./V2DialogProvider";
import { mutationRequestBody, type PendingMutation } from "@/lib/v2-mutation-client";
import { EmptyState, FieldError, LoadingSkeleton } from "./V2UiStates";
import {
  deposits, fundsSummary, heldAtBalance, moneyRound, monthDeposits,
  netHoldings, sumMoney, withdrawalError, type DemoFund,
} from "./funds-demo-math";
import { editBankBalance, linkedLoanExpenses, type Bank, type Expense, type ExpenseStatus } from "./funds-demo-links";
import { MANUAL_EXPENSES_STORAGE_KEY, readManualDemoExpenses, writeManualDemoExpenses } from "./funds-demo-storage";
import type { Loan } from "./loan-demo-math";
import { expenseSelection, selectVisibleExpenseIds, toggleExpenseId } from "./funds-demo-selection";

type Tab = "expenses" | "archive" | "bin" | "ledger";
type FormKind = "expense" | "bank" | "fund" | null;
const php = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const cash = (n: number) => php.format(n);
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dateLabel = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
const liveDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const today = liveDate();
const originalExpenses: Expense[] = [
  { id: 2, name: "Household contribution", amount: 3800, date: "2026-10-29", source: "manual", status: "active" },
  { id: 4, name: "Office supplies", amount: 1490.5, date: "2026-10-12", source: "manual", status: "archived" },
  { id: 5, name: "Old receipt", amount: 750, date: "2026-09-20", source: "manual", status: "trashed" },
];
const originalFunds: DemoFund[] = [
  { id: 1, name: "Emergency reserve", code: "EMRG", color: "#f97316", goal: 120000, perMonth: 6000,
    accounts: [{ name: "BPI Savings", rate: "2.5" }, { name: "Cash", rate: "" }],
    entries: [
      { id: 1, year: 2026, month: 9, heldAt: "BPI Savings", amount: 7000 },
      { id: 2, year: 2026, month: 10, heldAt: "BPI Savings", amount: 7500 },
      { id: 3, year: 2026, month: 11, heldAt: "Cash", amount: 3000 },
    ],
    withdrawals: [{ id: 1, amount: 1500, heldAt: "Cash", date: "2026-10-20", note: "Emergency purchase" }],
  },
  { id: 2, name: "Travel fund", code: "TRVL", color: "#0f9f90", goal: 50000, perMonth: 2500,
    accounts: [{ name: "Digital bank", rate: "3.5" }],
    entries: [
      { id: 1, year: 2026, month: 9, heldAt: "Digital bank", amount: 4000 },
      { id: 2, year: 2026, month: 10, heldAt: "Digital bank", amount: 2500 },
    ], withdrawals: [],
  },
];

const emptyExpense = { name: "", amount: "", date: today };
const emptyBank = { name: "", amount: "" };
const emptyFund = { name: "", code: "", goal: "", perMonth: "", color: "#f97316" };

export default function FundsDemo({ addSignal, loans, setLoans, banks, setBanks, staging = false }: { addSignal: number; loans: Loan[]; setLoans: React.Dispatch<React.SetStateAction<Loan[]>>; banks: Bank[]; setBanks: React.Dispatch<React.SetStateAction<Bank[]>>; staging?: boolean }) {
  const { confirm: askConfirmation } = useV2Dialog();
  const [tab, setTab] = useState<Tab>("expenses");
  const [manualExpenses, setManualExpenses] = useState<Expense[]>(originalExpenses);
  const [expenseStoreStatus, setExpenseStoreStatus] = useState<"loading" | "available" | "blocked">("loading");
  const expenses = useMemo(() => staging ? manualExpenses : [...manualExpenses, ...linkedLoanExpenses(loans)], [manualExpenses, loans, staging]);
  const [funds, setFunds] = useState<DemoFund[]>(originalFunds);
  const [year, setYear] = useState(2026);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [form, setForm] = useState<FormKind>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [expenseForm, setExpenseForm] = useState(emptyExpense);
  const [bankForm, setBankForm] = useState(emptyBank);
  const [fundForm, setFundForm] = useState(emptyFund);
  const [monthView, setMonthView] = useState<{ id: number; month: number } | null>(null);
  const [loanView, setLoanView] = useState<number | null>(null);
  const [depositForm, setDepositForm] = useState({ heldAt: "", amount: "" });
  const [withdrawForm, setWithdrawForm] = useState({ heldAt: "", amount: "", date: staging ? liveDate() : today, note: "" });
  const [error, setError] = useState("");
  const [validateForm, setValidateForm] = useState(false);
  const [validateDeposit, setValidateDeposit] = useState(false);
  const [validateWithdrawal, setValidateWithdrawal] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const pendingMutation = useRef<PendingMutation | null>(null);
  const [loaded, setLoaded] = useState(!staging);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!staging) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v2/staging/funds", {
          credentials: "same-origin", cache: "no-store", signal: controller.signal,
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load Funds.");
        if (controller.signal.aborted) return;
        setManualExpenses(result.expenses as Expense[]);
        setBanks(result.banks as Bank[]);
        setFunds(result.funds as DemoFund[]);
        setLoadFailed(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setError(error instanceof Error ? error.message : "Could not load Funds.");
      } finally {
        if (!controller.signal.aborted) setLoaded(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [staging, setBanks]);

  async function saveStaging(action: object): Promise<boolean> {
    if (pending) return false;
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v2/staging/funds", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: mutationRequestBody(action, pendingMutation),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Funds save failed.");
      pendingMutation.current = null;
      setManualExpenses(result.expenses as Expense[]);
      setBanks(result.banks as Bank[]);
      setFunds(result.funds as DemoFund[]);
      setNotice("Saved to your account.");
      return true;
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Save failed. Reload before retrying.");
      return false;
    } finally {
      setPending(false);
    }
  }
  const [pendingStatus, setPendingStatus] = useState<{ ids: number[]; status: ExpenseStatus | "deleted" } | null>(null);

  useEffect(() => {
    if (staging) return;
    // Restore browser data after hydration, without synchronous effect-time updates.
    const timer = window.setTimeout(() => {
      try {
        setManualExpenses(readManualDemoExpenses(window.localStorage.getItem(MANUAL_EXPENSES_STORAGE_KEY), originalExpenses));
        setExpenseStoreStatus("available");
      } catch {
        setExpenseStoreStatus("blocked");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [staging]);

  useEffect(() => { if (addSignal > 0) openExpense(); }, [addSignal]);
  useEffect(() => {
    const closeOnEscape = (e: KeyboardEvent) => { if (e.key === "Escape") { setForm(null); setMonthView(null); setLoanView(null); setPendingStatus(null); setError(""); } };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, []);

  const active = expenses.filter(e => e.status === "active");
  const bankTotal = sumMoney(banks.map(b => b.amount));
  const expensesTotal = sumMoney(active.map(e => e.amount));
  const summary = fundsSummary(funds);
  const visible = useMemo(() => expenses.filter(e => (tab === "bin" ? (e.status === "trashed" || e.status === "archived" || e.status === "completed") : e.status === "active") && e.name.toLowerCase().includes(search.trim().toLowerCase())).sort((a, b) => b.date.localeCompare(a.date)), [expenses, tab, search]);
  const expPage = usePagination(visible, 5);
  const { selected: selectedVisible, actionable: selectedActionable, linkedOnlyCount: selectedLoanCount } = expenseSelection(visible, selected, staging);
  const selectedTotal = sumMoney(selectedVisible.map(e => e.amount));
  const viewedFund = funds.find(f => f.id === monthView?.id);
  const viewedLoan = expenses.find(e => e.id === loanView);
  const monthly = months.map((_, i) => sumMoney(funds.map(f => monthDeposits(f, year, i + 1))));
  const maximumMonth = Math.max(1, ...monthly);

  function persistManualExpenses(next: Expense[]): boolean {
    // Save in the same user action, not in a later React effect that may never
    // run if the user navigates or refreshes immediately.
    try {
      writeManualDemoExpenses(window.localStorage, next);
      setExpenseStoreStatus("available");
      return true;
    } catch {
      setExpenseStoreStatus("blocked");
      return false;
    }
  }
  const formIssue = (invalid: boolean, message: string) => validateForm && invalid ? message : undefined;
  const depositIssue = (invalid: boolean, message: string) => validateDeposit && invalid ? message : undefined;
  const withdrawalIssue = (invalid: boolean, message: string) => validateWithdrawal && invalid ? message : undefined;
  const positiveInvalid = (value: string) => !value.trim() || !Number.isFinite(Number(value)) || Number(value) <= 0;
  const nonnegativeInvalid = (value: string) => !value.trim() || !Number.isFinite(Number(value)) || Number(value) < 0;

  function changeTab(next: Tab) { setTab(next); setSelected([]); setSearch(""); setError(""); }
  function openExpense() { setValidateForm(false); setEditingId(null); setExpenseForm(staging ? { ...emptyExpense, date: liveDate() } : emptyExpense); setForm("expense"); setError(""); }
  function openBank(bank?: Bank) { setValidateForm(false); setEditingId(bank?.id ?? null); setBankForm({ name: bank?.name ?? "", amount: bank ? String(bank.amount) : "" }); setForm("bank"); setError(""); }
  function openFund(fund?: DemoFund) {
    setValidateForm(false);
    setEditingId(fund?.id ?? null);
    setFundForm(fund ? { name: fund.name, code: fund.code, goal: String(fund.goal), perMonth: String(fund.perMonth), color: fund.color } : emptyFund);
    setForm("fund"); setError("");
  }
  async function submitExpense(e: React.FormEvent<HTMLFormElement>) {
    setValidateForm(true);
    e.preventDefault(); const amount = Number(expenseForm.amount);
    if (!expenseForm.name.trim() || !Number.isFinite(amount) || amount <= 0 || !expenseForm.date) { setError("Enter a name, valid date and positive amount."); return; }
    const next: Expense[] = [{ id: Math.max(0, ...manualExpenses.map(x => x.id)) + 1, name: expenseForm.name.trim(), amount: moneyRound(amount), date: expenseForm.date, status: "active", source: "manual" }, ...manualExpenses];
    if (staging) {
      if (await saveStaging({ action: "expense-create", name: expenseForm.name.trim(), amount, date: expenseForm.date })) {
        setForm(null); changeTab("expenses");
      }
    } else {
      const saved = persistManualExpenses(next);
      setManualExpenses(next);
      setForm(null); changeTab("expenses");
      setNotice(saved ? "Sample expense saved in this browser, not the production database." : "Expense added temporarily, but saving to browser storage failed. It will not survive a refresh.");
    }
  }
  async function submitBank(e: React.FormEvent<HTMLFormElement>) {
    setValidateForm(true);
    e.preventDefault(); const amount = Number(bankForm.amount);
    if (!bankForm.name.trim() || bankForm.amount.trim() === "" || !Number.isFinite(amount)) { setError("Enter the bank name and a valid amount."); return; }
    const name = bankForm.name.trim();
    if (staging) {
      if (await saveStaging({ action: "bank-save", id: editingId, name, amount })) setForm(null);
    } else {
      if (editingId !== null) setBanks(prev => prev.map(b => b.id === editingId ? editBankBalance(b, { name, amount }, new Date().toISOString()) : b));
      else setBanks(prev => [...prev, { id: Math.max(0, ...prev.map(b => b.id)) + 1, name, amount: moneyRound(amount), history: [] }]);
      setForm(null); setNotice("Sample bank balance updated.");
    }
  }
  async function submitFund(e: React.FormEvent<HTMLFormElement>) {
    setValidateForm(true);
    e.preventDefault(); const goal = Number(fundForm.goal), perMonth = Number(fundForm.perMonth);
    if (!fundForm.name.trim() || !Number.isFinite(goal) || !Number.isFinite(perMonth) || goal < 0 || perMonth < 0 || !fundForm.goal || !fundForm.perMonth) { setError("Enter a fund name and nonnegative goal and monthly target."); return; }
    const fields = { name: fundForm.name.trim(), code: fundForm.code.trim(), color: fundForm.color, goal: moneyRound(goal), perMonth: moneyRound(perMonth) };
    if (staging) {
      if (await saveStaging({ action: "fund-save", id: editingId, ...fields })) setForm(null);
    } else {
      if (editingId !== null) setFunds(prev => prev.map(f => f.id === editingId ? { ...f, ...fields } : f));
      else setFunds(prev => [...prev, { id: Math.max(0, ...prev.map(f => f.id)) + 1, ...fields, accounts: [], entries: [], withdrawals: [] }]);
      setForm(null); setNotice("Sample savings fund saved.");
    }
  }
  async function applyExpenseStatus(ids: number[], status: ExpenseStatus | "deleted") {
    if (staging) {
      if (await saveStaging(status === "deleted"
        ? { action: "expense-delete", ids }
        : { action: "expense-status", ids, status })) setSelected([]);
      return;
    }
    const loanIds = new Set(expenses.filter(e => ids.includes(e.id) && e.loanId !== undefined).map(e => e.loanId!));
    if (status === "deleted") {
      // Deleting a linked expense must never silently destroy the actual loan.
      const next = manualExpenses.filter(e => !ids.includes(e.id));
      persistManualExpenses(next);
      setManualExpenses(next);
    } else {
      const next = manualExpenses.map(e => ids.includes(e.id) ? { ...e, status } : e);
      persistManualExpenses(next);
      setManualExpenses(next);
      if (loanIds.size) setLoans(prev => prev.map(loan => loanIds.has(loan.id) ? { ...loan, status } : loan));
    }
    setSelected([]); setNotice("Demo records updated in Funds and, for linked loans, Money Lent.");
  }
  function updateExpenseStatus(ids: number[], status: ExpenseStatus | "deleted") {
    if (!ids.length) return;
     if (staging && expenses.some(e => ids.includes(e.id) && e.source === "loan")) {
      setNotice("Linked Money Lent expenses must be managed from Money Lent.");
      return;
    }
    if (status === "deleted" && expenses.some(e => ids.includes(e.id) && e.loanId !== undefined)) {
      setNotice("Linked loan records cannot be permanently deleted from Funds. Manage the loan in Money Lent.");
      return;
    }
    if (status === "archived" || status === "trashed" || status === "deleted") {
      setPendingStatus({ ids, status }); // Requires the on-page confirmation dialog, including for bulk actions.
      return;
    }
    applyExpenseStatus(ids, status);
  }
  function openMonth(id: number, month: number) {
    setValidateDeposit(false);
    setValidateWithdrawal(false);
    setMonthView({ id, month }); setDepositForm({ heldAt: "", amount: "" }); setWithdrawForm({ heldAt: "", amount: "", date: today, note: "" }); setError("");
  }
  function updateFund(id: number, fn: (fund: DemoFund) => DemoFund) { setFunds(prev => prev.map(f => f.id === id ? fn(f) : f)); }
  async function addDeposit(e: React.FormEvent<HTMLFormElement>) {
    setValidateDeposit(true);
    e.preventDefault(); if (!viewedFund || !monthView) return;
    const amount = Number(depositForm.amount), name = depositForm.heldAt.trim();
    if (!name || !Number.isFinite(amount) || amount <= 0) { setError("Enter a held-at location and positive deposit."); return; }
    const matched = viewedFund.accounts.find(a => a.name.toLowerCase() === name.toLowerCase());
    const heldAt = matched?.name ?? name;
    if (staging) {
      if (await saveStaging({ action: "deposit", fundId: viewedFund.id, year, month: monthView.month, heldAt, amount })) {
        setDepositForm({ heldAt, amount: "" });
        setError("");
      }
      return;
    }
    updateFund(viewedFund.id, f => ({
      ...f, accounts: matched ? f.accounts : [...f.accounts, { name: heldAt, rate: "" }],
      entries: [...f.entries, { id: Math.max(0, ...f.entries.map(x => x.id)) + 1, amount: moneyRound(amount), heldAt, year, month: monthView.month }],
    }));
    setDepositForm({ heldAt, amount: "" }); setError(""); setNotice("Sample deposit recorded.");
  }
  async function addWithdrawal(e: React.FormEvent<HTMLFormElement>) {
    setValidateWithdrawal(true);
    e.preventDefault(); if (!viewedFund) return;
    const amount = Number(withdrawForm.amount), heldAt = withdrawForm.heldAt;
    const validation = withdrawalError(viewedFund, heldAt, amount);
    if (validation) { setError(validation); return; }
    if (staging) {
      if (await saveStaging({
        action: "withdrawal", fundId: viewedFund.id, heldAt, amount,
        date: withdrawForm.date || (staging ? liveDate() : today), note: withdrawForm.note.trim(),
      })) {
        setWithdrawForm(prev => ({ ...prev, amount: "", note: "" }));
        setError("");
      }
      return;
    }
    updateFund(viewedFund.id, f => ({ ...f, withdrawals: [...f.withdrawals, {
      id: Math.max(0, ...f.withdrawals.map(x => x.id)) + 1, amount: moneyRound(amount),
      heldAt, date: withdrawForm.date || (staging ? liveDate() : today), note: withdrawForm.note.trim(),
    }] }));
    setWithdrawForm(prev => ({ ...prev, amount: "", note: "" })); setError(""); setNotice("Sample withdrawal recorded.");
  }
  async function removeFund(id: number) {
    if (!await askConfirmation(staging
      ? "Permanently delete this savings fund and all its deposits, withdrawals, and accounts? This cannot be undone."
      : "Delete this demo fund and its deposits and withdrawals?")) return;
    if (staging) {
      await saveStaging({ action: "fund-delete", id });
    } else {
      setFunds(prev => prev.filter(f => f.id !== id)); setNotice("Sample fund deleted.");
    }
  }

  if (staging && !loaded) return <LoadingSkeleton label="Loading Funds records" />;
  if (staging && loadFailed) return <EmptyState title="Could not load Funds" description={error || "Check your connection or sign in again, then reload."} />;

  return (
    <section className="fd" aria-label="Funds demo workspace">
      <div className="fd-heading"><div><h2>Funds workspace <InfoTip text="Manage expenses, account balances and your savings goals from this workspace."/></h2><p>{staging ? "Expenses, balances and savings ledger from your account." : "Expenses, bank balances and savings ledger — interactive sample data."}</p></div><span className="fd-demo">{staging ? "V2 STAGING · AUTHENTICATED RECORDS" : "LOCAL DEMO · EXPENSES SAVED IN BROWSER"}</span></div>
      {!staging && expenseStoreStatus === "blocked" && <div className="fd-error" role="alert">Browser storage is unavailable or refused the save. Manual expenses will not survive a refresh. Open this preview in a browser with site storage enabled.</div>}
      {notice && <div className="fd-message" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
      <div className="fd-tabs" role="tablist" aria-label="Funds views">
        {([["expenses","Expenses"],["bin","Bin"],["ledger","Savings ledger"]] as const).map(([id,label]) =>
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? "fd-active" : ""} onClick={() => changeTab(id)}>{label}{id === "bin" ? " (" + expenses.filter(e => e.status === "trashed" || e.status === "archived" || e.status === "completed").length + ")" : ""}</button>
        )}
      </div>

      {tab !== "ledger" ? (
        <>
          {tab === "expenses" && (
            <>
              <div className="fd-overview">
                <article className="fd-panel fd-stat"><span>Supposed balance</span><strong>{cash(sumMoney([bankTotal, expensesTotal]))}</strong><small>In banks + active expenses · original formula</small></article>
                <article className="fd-panel fd-stat"><span>Total expenses</span><strong>{cash(expensesTotal)}</strong><small>Active expense records only</small></article>
                <article className="fd-panel fd-stat"><span>In banks</span><strong>{cash(bankTotal)}</strong><small>{banks.length} tracked balances</small></article>
              </div>
              <section className="fd-panel fd-bank">
                <div className="fd-section-head"><div><h3>Bank balances <InfoTip text="Keep track of the amounts you enter for each account. Open Edit to review dated changes."/></h3><p>{staging ? "Database balance snapshots · changes are recorded in edit history" : "Manual balance snapshots with dated edit history · not linked to transactions"}</p></div><button className="fd-link" type="button" onClick={() => openBank()}>+ Add bank</button></div>
                <div className="fd-bank-grid">
                  {banks.map(bank => <div className="fd-bank-item" key={bank.id}><div><strong>{bank.name}</strong><span>{cash(bank.amount)}</span></div><div className="fd-actions"><button type="button" onClick={() => openBank(bank)}>Edit</button><button type="button" className="fd-danger" disabled={pending} onClick={async () => {
  if (await askConfirmation(staging ? "Permanently delete this bank balance?" : "Delete this demo bank balance?")) {
    if (staging) void saveStaging({ action: "bank-delete", id: bank.id });
    else setBanks(prev => prev.filter(b => b.id !== bank.id));
  }
}}>Delete</button></div></div>)}
                  {!banks.length && <p className="fd-empty">No bank balances yet.</p>}
                </div>
              </section>
            </>
          )}
          <section className="fd-panel fd-expenses">
            <div className="fd-section-head"><div><h3>{tab === "expenses" ? "Expense records" : tab === "archive" ? "Archived expenses" : "Expense bin"} <InfoTip text="Add and review spending, archive records you no longer need in your active list, or restore records from the bin."/></h3><p>{staging ? "Search, archive, bin or restore manual entries. Loan-linked expenses must be managed from Money Lent. Manual expenses can be permanently deleted from the Bin after confirmation." : "Search, select, archive, restore or delete sample entries."}</p></div>{tab === "expenses" && <button type="button" className="fd-primary" onClick={openExpense}>+ Add expense</button>}</div>
            <div className="fd-toolbar"><label className="fd-search">Search expenses<input value={search} onChange={e => { setSearch(e.target.value); setSelected([]); }} placeholder="Search by name" /></label><div className="fd-count">{visible.length} record{visible.length === 1 ? "" : "s"}</div></div>
            {visible.length > 0 && <div className="fd-selection"><label><input type="checkbox" checked={selectedVisible.length === visible.length} onChange={e => setSelected(selectVisibleExpenseIds(visible, e.target.checked))} /> Select all visible</label><span>{selectedVisible.length} selected · {cash(selectedTotal)}</span></div>}
            {selectedVisible.length > 0 && <>
              {staging && selectedLoanCount > 0 && <p className="fd-selection-note" role="status">
                {selectedLoanCount} linked Money Lent expense{selectedLoanCount === 1 ? "" : "s"} selected for review only. Bulk changes affect {selectedActionable.length} selected manual expense{selectedActionable.length === 1 ? "" : "s"}; manage linked loan records in Money Lent.
              </p>}
              <div className="fd-bulk">
                {tab !== "expenses" && <button disabled={pending || selectedActionable.length === 0} onClick={() => updateExpenseStatus(selectedActionable.map(e => e.id), "active")}>Restore selected</button>}
                <button className="fd-danger" disabled={pending || selectedActionable.length === 0} onClick={() => updateExpenseStatus(selectedActionable.map(e => e.id), tab === "bin" ? "deleted" : "trashed")}>{tab === "bin" ? "Delete forever" : "Move to bin"}</button>
                <button onClick={() => setSelected([])}>Clear</button>
              </div>
            </>}
            <div className="fd-expense-head" aria-hidden="true"><span>Name / source</span><span>Date</span><span>Amount</span><span>Actions</span></div>
            <div className="fd-expense-list">{expPage.pageItems.map(expense =>
              <div className="fd-expense-row" key={expense.id}>
                <div className="fd-expense-name"><input type="checkbox" aria-label={"Select " + expense.name} checked={selected.includes(expense.id)} onChange={e => setSelected(prev => toggleExpenseId(prev, expense.id, e.target.checked))} /><div>{expense.source === "loan" ? <button type="button" className="fd-loan-link" onClick={() => setLoanView(expense.id)}>{expense.name}</button> : <strong>{expense.name}</strong>}<small>{expense.source === "loan" ? "Linked Money Lent · " + (expense.status === "completed" ? "Completed" : expense.status === "archived" ? "Archived" : expense.status === "trashed" ? "In bin" : "Active") : "Manual expense"}</small></div></div>
                <span className="fd-expense-date">{dateLabel(expense.date)}</span><strong className="fd-expense-amount">{cash(expense.amount)}</strong>
                <div className="fd-actions">
                  {(!staging || expense.source === "manual") && <>
                    {tab !== "expenses" && <button onClick={() => updateExpenseStatus([expense.id], "active")}>Restore</button>}
                    <button className="fd-danger" disabled={pending} onClick={() => updateExpenseStatus([expense.id], tab === "bin" ? "deleted" : "trashed")}>{tab === "bin" ? "Delete" : "Move to bin"}</button>
                  </>}
                </div>
              </div>)}
              {!visible.length && <EmptyState title={search.trim() ? "No search results" : "No expenses in this section"} description={search.trim() ? "No expenses match your search. Clear the search to see all records in this section." : tab === "expenses" ? "Add an expense to start tracking spending." : "Expenses moved to this section will appear here."} action={search.trim() ? { label: "Clear search", onClick: () => setSearch("") } : tab === "expenses" ? { label: "Add expense", onClick: openExpense } : undefined} />}
            </div>
            <V3Pagination
              page={expPage.page}
              totalPages={expPage.totalPages}
              pageSize={expPage.pageSize}
              totalItems={expPage.totalItems}
              onPageChange={expPage.setPage}
              onPageSizeChange={expPage.setPageSize}
            />
          </section>
        </>
      ) : (
        <>
          <div className="fd-ledger-bar"><div><h3>Savings ledger <InfoTip text="Set savings goals, track monthly deposits and withdrawals, and see where your money is held."/></h3><p>Track goals, monthly deposits, held-at accounts and withdrawals.</p></div><div className="fd-ledger-controls"><button type="button" aria-label="Previous year" onClick={() => setYear(y => y - 1)}>‹</button><select aria-label="Select savings year" value={year} onChange={e => setYear(Number(e.target.value))}>{Array.from({ length: 11 }, (_, i) => year - 5 + i).map(y => <option key={y} value={y}>{y}</option>)}</select><button type="button" aria-label="Next year" onClick={() => setYear(y => y + 1)}>›</button><button type="button" className="fd-primary" onClick={() => openFund()}>+ Add fund</button></div></div>
          <div className="fd-overview">
            <article className="fd-panel fd-stat"><span>Total goal</span><strong>{cash(summary.goals)}</strong><small>Across all savings funds</small></article>
            <article className="fd-panel fd-stat"><span>Deposits recorded</span><strong>{cash(summary.deposited)}</strong><small>All years, before withdrawals · original progress basis</small></article>
            <article className="fd-panel fd-stat"><span>Current holdings</span><strong>{cash(summary.held)}</strong><small>Deposits less withdrawals</small></article>
          </div>
          <section className="fd-panel fd-chart"><div className="fd-section-head"><div><h3>Monthly deposits · {year}</h3><p>Tap a fund month below to manage its entries.</p></div><span className="fd-count">{cash(sumMoney(monthly))} this year</span></div><div className="fd-bars">{monthly.map((amount,i) => <div className="fd-bar-wrap" key={i} title={months[i] + ": " + cash(amount)}><div className="fd-bar-track"><div className="fd-bar" style={{ height: (amount === 0 ? 0 : Math.max(6, amount / maximumMonth * 100)) + "%" }} /></div><span>{months[i]}</span></div>)}</div></section>
          <div className="fd-fund-grid">
            {funds.map(fund => { const saved = deposits(fund), pct = fund.goal > 0 ? Math.min(100, saved / fund.goal * 100) : 0; return (
              <article className="fd-panel fd-fund" key={fund.id}>
                <div className="fd-fund-header"><div className="fd-fund-title"><i style={{ background: fund.color }} /><div><h3>{fund.name}</h3><small>{fund.code || "No code"} · {cash(fund.perMonth)} monthly target</small></div></div><div className="fd-actions"><button type="button" onClick={() => openFund(fund)}>Edit</button><button type="button" className="fd-danger" disabled={pending} onClick={() => void removeFund(fund.id)}>Delete</button></div></div>
                <div className="fd-progress-head"><span>{cash(saved)} deposited</span><strong>{cash(fund.goal)} goal</strong></div><div className="fd-progress"><div style={{ background: fund.color, width: pct + "%" }} /></div>
                <p className="fd-holdings">{cash(netHoldings(fund))} held after withdrawals · {pct.toFixed(1)}% of goal deposited</p>
                <div className="fd-month-grid">{months.map((month, i) => <button key={month} type="button" onClick={() => openMonth(fund.id, i + 1)} className={monthDeposits(fund, year, i + 1) > 0 ? "fd-has-entry" : ""} title={month + ": " + cash(monthDeposits(fund, year, i + 1))} aria-label={month + " " + year + ": " + cash(monthDeposits(fund, year, i + 1))} style={monthDeposits(fund, year, i + 1) > 0 ? { borderColor: fund.color } : undefined}>{month.slice(0,1)}<small>{monthDeposits(fund, year, i + 1) ? "•" : "+"}</small></button>)}</div>
                <div className="fd-held"><h4>Held at</h4>{fund.accounts.length ? fund.accounts.map(account => <div className="fd-held-row" key={account.name}><span>{account.name}<small>{cash(heldAtBalance(fund, account.name))}</small></span><label>Rate <input type="text" aria-label={"Rate for " + account.name} value={account.rate} placeholder="—" disabled={pending} onChange={e => updateFund(fund.id, f => ({ ...f, accounts: f.accounts.map(a => a.name === account.name ? { ...a, rate: e.target.value } : a) }))} onBlur={e => { if (staging) void saveStaging({ action: "account-rate", fundId: fund.id, name: account.name, rate: e.currentTarget.value }); }} /></label></div>) : <p className="fd-empty">Add a monthly deposit to create a held-at account.</p>}</div>
                <details className="fd-withdrawals"><summary>Withdrawals ({fund.withdrawals.length})</summary>{fund.withdrawals.length ? fund.withdrawals.map(w => <div className="fd-withdraw-row" key={w.id}><span>{dateLabel(w.date)} · {w.heldAt}{w.note ? " · " + w.note : ""}</span><strong>−{cash(w.amount)}</strong><button type="button" disabled={pending} onClick={async () => {
  if (!await askConfirmation(staging ? "Permanently remove this withdrawal?" : "Remove this demo withdrawal?")) return;
  if (staging) void saveStaging({ action: "withdrawal-delete", fundId: fund.id, withdrawalId: w.id });
  else updateFund(fund.id, f => ({ ...f, withdrawals: f.withdrawals.filter(x => x.id !== w.id) }));
}}>Remove</button></div>) : <p className="fd-empty">No withdrawals recorded.</p>}<button type="button" className="fd-link" onClick={() => openMonth(fund.id, 11)}>Record withdrawal →</button></details>
              </article>
            ); })}
            {!funds.length && <div className="fd-panel fd-empty">No savings funds yet. Add a fund to begin.</div>}
          </div>
        </>
      )}

      {pendingStatus && <div className="fd-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setPendingStatus(null); }}><section role="alertdialog" aria-modal="true" aria-labelledby="fd-confirm-title" aria-describedby="fd-confirm-description" className="fd-modal fd-confirm"><div className="fd-modal-head"><h3 id="fd-confirm-title">Confirm {pendingStatus.status === "archived" ? "archive" : pendingStatus.status === "trashed" ? "move to bin" : "permanent deletion"}</h3></div><p id="fd-confirm-description">Are you sure you want to {pendingStatus.status === "archived" ? "archive" : pendingStatus.status === "trashed" ? "move to the bin" : "permanently delete"} {pendingStatus.ids.length} record{pendingStatus.ids.length === 1 ? "" : "s"}? {pendingStatus.status === "deleted" ? "This cannot be undone." : "Any linked Money Lent record will receive the same status."}</p><div className="fd-confirm-actions"><button type="button" className="fd-secondary" autoFocus onClick={() => setPendingStatus(null)}>Cancel</button><button type="button" className="fd-primary" onClick={() => { applyExpenseStatus(pendingStatus.ids, pendingStatus.status); setPendingStatus(null); }}>Confirm {pendingStatus.status === "archived" ? "archive" : pendingStatus.status === "trashed" ? "move to bin" : "delete"}</button></div></section></div>}

      {loanView !== null && viewedLoan && <div className="fd-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setLoanView(null); }}><section role="dialog" aria-modal="true" aria-label="Loan expense details" className="fd-modal"><div className="fd-modal-head"><h3>Loan expense details</h3><button aria-label="Close" onClick={() => setLoanView(null)}>×</button></div><p>{viewedLoan.name}</p><div className="fd-detail-grid"><div>Original principal<strong>{cash(viewedLoan.principal ?? viewedLoan.amount)}</strong></div><div>Current expense<strong>{cash(viewedLoan.amount)}</strong></div><div>Principal repaid<strong>{cash(Math.max(0, (viewedLoan.principal ?? 0) - viewedLoan.amount))}</strong></div></div><h4>Principal repayment history</h4>{(viewedLoan.deductions ?? []).map((d,i) => <div className="fd-withdraw-row" key={i}>{dateLabel(d.date)}<strong>{cash(d.amount)}</strong></div>)}{!viewedLoan.deductions?.length && <p>No principal deductions yet.</p>}<p className="fd-note">Synced with Money Lent in this demo session. Principal repayments reduce this expense, additional principal increases it, and interest-only payments do not change it. Status: {viewedLoan.status}. Bank balances are not debited.</p></section></div>}

      {form && <div className="fd-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setForm(null); }}><section role="dialog" aria-modal="true" aria-labelledby="fd-form-title" className="fd-modal"><div className="fd-modal-head"><h3 id="fd-form-title">{form === "expense" ? "Add expense" : form === "bank" ? editingId === null ? "Add bank balance" : "Edit bank balance" : editingId === null ? "Add savings fund" : "Edit savings fund"}</h3><button type="button" aria-label="Close" onClick={() => setForm(null)}>×</button></div>
        {error && <p className="fd-error" role="alert">{error}</p>}
        {form === "expense" && <form className="fd-form" onInvalidCapture={() => setValidateForm(true)} onSubmit={submitExpense}><label>Name<input required value={expenseForm.name} aria-invalid={Boolean(formIssue(!expenseForm.name.trim(), 'Enter an expense name.'))} aria-describedby={formIssue(!expenseForm.name.trim(), 'Enter an expense name.') ? "fd-expense-name-error" : undefined} onChange={e => setExpenseForm(p => ({ ...p, name: e.target.value }))}/><FieldError id="fd-expense-name-error" message={formIssue(!expenseForm.name.trim(), 'Enter an expense name.')} /></label><label>Amount (₱)<input type="number" step="0.01" min="0.01" required value={expenseForm.amount} aria-invalid={Boolean(formIssue(positiveInvalid(expenseForm.amount), 'Enter a positive amount.'))} aria-describedby={formIssue(positiveInvalid(expenseForm.amount), 'Enter a positive amount.') ? "fd-expense-amount-error" : undefined} onChange={e => setExpenseForm(p => ({ ...p, amount: e.target.value }))}/><FieldError id="fd-expense-amount-error" message={formIssue(positiveInvalid(expenseForm.amount), 'Enter a positive amount.')} /></label><label>Date<input type="date" required value={expenseForm.date} aria-invalid={Boolean(formIssue(!expenseForm.date, 'Choose a date.'))} aria-describedby={formIssue(!expenseForm.date, 'Choose a date.') ? "fd-expense-date-error" : undefined} onChange={e => setExpenseForm(p => ({ ...p, date: e.target.value }))}/><FieldError id="fd-expense-date-error" message={formIssue(!expenseForm.date, 'Choose a date.')} /></label><button className="fd-primary" type="submit" disabled={pending}>{pending ? "Saving…" : staging ? "Save staging expense" : "Save demo expense"}</button><p className="fd-note">{staging ? "Saves only to the isolated V2 testing database. Existing records are never replaced wholesale." : "Expense changes stay in this browser after refresh. This preview does not write to the production database."}</p></form>}
        {form === "bank" && <><form className="fd-form" onInvalidCapture={() => setValidateForm(true)} onSubmit={submitBank}><label>Bank / account name<input required value={bankForm.name} aria-invalid={Boolean(formIssue(!bankForm.name.trim(), 'Enter a bank or account name.'))} aria-describedby={formIssue(!bankForm.name.trim(), 'Enter a bank or account name.') ? "fd-bank-name-error" : undefined} onChange={e => setBankForm(p => ({ ...p, name: e.target.value }))}/><FieldError id="fd-bank-name-error" message={formIssue(!bankForm.name.trim(), 'Enter a bank or account name.')} /></label><label>Amount (₱)<input type="number" step="0.01" required value={bankForm.amount} aria-invalid={Boolean(formIssue(!bankForm.amount.trim() || !Number.isFinite(Number(bankForm.amount)), 'Enter a valid bank balance.'))} aria-describedby={formIssue(!bankForm.amount.trim() || !Number.isFinite(Number(bankForm.amount)), 'Enter a valid bank balance.') ? "fd-bank-amount-error" : undefined} onChange={e => setBankForm(p => ({ ...p, amount: e.target.value }))}/><FieldError id="fd-bank-amount-error" message={formIssue(!bankForm.amount.trim() || !Number.isFinite(Number(bankForm.amount)), 'Enter a valid bank balance.')} /></label><button className="fd-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save bank balance"}</button></form>{editingId !== null && <section className="fd-bank-history" aria-label="Balance edit history"><h4>Balance edit history</h4>{(banks.find(b => b.id === editingId)?.history ?? []).length ? <ol>{banks.find(b => b.id === editingId)!.history.map((edit, index) => <li key={edit.at + index}><time dateTime={edit.at}>{new Date(edit.at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</time><span>{cash(edit.previousAmount)} → {cash(edit.amount)}</span>{edit.previousName !== edit.name && <small>{edit.previousName} → {edit.name}</small>}</li>)}</ol> : <p>No edits recorded yet. New changes will appear here with their date and time.</p>}<p>{staging ? "Only changes recorded after history tracking was enabled are shown. Edits are saved in staging and persist after refresh." : "History is saved in this demo browser only."}</p></section>}</>}
        {form === "fund" && <form className="fd-form" onInvalidCapture={() => setValidateForm(true)} onSubmit={submitFund}><label>Fund name<input required value={fundForm.name} aria-invalid={Boolean(formIssue(!fundForm.name.trim(), 'Enter a fund name.'))} aria-describedby={formIssue(!fundForm.name.trim(), 'Enter a fund name.') ? "fd-fund-name-error" : undefined} onChange={e => setFundForm(p => ({ ...p, name: e.target.value }))}/><FieldError id="fd-fund-name-error" message={formIssue(!fundForm.name.trim(), 'Enter a fund name.')} /></label><label>Code<input value={fundForm.code} onChange={e => setFundForm(p => ({ ...p, code: e.target.value }))}/></label><div className="fd-two"><label>Goal (₱)<input type="number" step="0.01" min="0" required value={fundForm.goal} aria-invalid={Boolean(formIssue(nonnegativeInvalid(fundForm.goal), 'Enter a goal of zero or greater.'))} aria-describedby={formIssue(nonnegativeInvalid(fundForm.goal), 'Enter a goal of zero or greater.') ? "fd-fund-goal-error" : undefined} onChange={e => setFundForm(p => ({ ...p, goal: e.target.value }))}/><FieldError id="fd-fund-goal-error" message={formIssue(nonnegativeInvalid(fundForm.goal), 'Enter a goal of zero or greater.')} /></label><label>Monthly target (₱)<input type="number" step="0.01" min="0" required value={fundForm.perMonth} aria-invalid={Boolean(formIssue(nonnegativeInvalid(fundForm.perMonth), 'Enter a monthly target of zero or greater.'))} aria-describedby={formIssue(nonnegativeInvalid(fundForm.perMonth), 'Enter a monthly target of zero or greater.') ? "fd-fund-target-error" : undefined} onChange={e => setFundForm(p => ({ ...p, perMonth: e.target.value }))}/><FieldError id="fd-fund-target-error" message={formIssue(nonnegativeInvalid(fundForm.perMonth), 'Enter a monthly target of zero or greater.')} /></label></div><label>Fund color<input type="color" value={fundForm.color} onChange={e => setFundForm(p => ({ ...p, color: e.target.value }))}/></label><button className="fd-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save savings fund"}</button></form>}
      </section></div>}

      {monthView && viewedFund && <div className="fd-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setMonthView(null); }}><section role="dialog" aria-modal="true" aria-labelledby="fd-month-title" className="fd-modal fd-month-modal"><div className="fd-modal-head"><h3 id="fd-month-title">{viewedFund.name} · {months[monthView.month-1]} {year}</h3><button type="button" aria-label="Close" onClick={() => setMonthView(null)}>×</button></div><p className="fd-note">Deposits and held-at account balances update immediately in this temporary demo.</p>{error && <p className="fd-error" role="alert">{error}</p>}
        <h4>Deposits this month · {cash(monthDeposits(viewedFund, year, monthView.month))}</h4>
        {viewedFund.entries.filter(e => e.month === monthView.month && e.year === year).map(entry => <div className="fd-withdraw-row" key={entry.id}><span>{entry.heldAt}</span><strong>{cash(entry.amount)}</strong><button type="button" disabled={pending} onClick={async () => {
  if (staging) {
    if (await askConfirmation("Permanently remove this deposit?")) {
      void saveStaging({ action: "deposit-delete", fundId: viewedFund.id, entryId: entry.id });
    }
  } else updateFund(viewedFund.id, f => ({ ...f, entries: f.entries.filter(x => x.id !== entry.id) }));
}}>Remove</button></div>)}
        <form className="fd-form fd-compact" onInvalidCapture={() => setValidateDeposit(true)} onSubmit={addDeposit}><label>Held at<input list="fd-held-options" required value={depositForm.heldAt} aria-invalid={Boolean(depositIssue(!depositForm.heldAt.trim(), 'Enter an account or location.'))} aria-describedby={depositIssue(!depositForm.heldAt.trim(), 'Enter an account or location.') ? "fd-deposit-account-error" : undefined} onChange={e => setDepositForm(p => ({ ...p, heldAt: e.target.value }))} placeholder="Account name" /><FieldError id="fd-deposit-account-error" message={depositIssue(!depositForm.heldAt.trim(), 'Enter an account or location.')} /><datalist id="fd-held-options">{viewedFund.accounts.map(a => <option key={a.name} value={a.name}/>)}</datalist></label><label>Deposit amount<input type="number" min="0.01" step="0.01" required value={depositForm.amount} aria-invalid={Boolean(depositIssue(positiveInvalid(depositForm.amount), 'Enter a positive deposit.'))} aria-describedby={depositIssue(positiveInvalid(depositForm.amount), 'Enter a positive deposit.') ? "fd-deposit-amount-error" : undefined} onChange={e => setDepositForm(p => ({ ...p, amount: e.target.value }))}/><FieldError id="fd-deposit-amount-error" message={depositIssue(positiveInvalid(depositForm.amount), 'Enter a positive deposit.')} /></label><button className="fd-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Add deposit"}</button></form>
        <h4>New withdrawal</h4><form className="fd-form fd-compact" onInvalidCapture={() => setValidateWithdrawal(true)} onSubmit={addWithdrawal}><label>Held at<select required value={withdrawForm.heldAt} aria-invalid={Boolean(withdrawalIssue(!withdrawForm.heldAt, 'Choose an account.'))} aria-describedby={withdrawalIssue(!withdrawForm.heldAt, 'Choose an account.') ? "fd-withdrawal-account-error" : undefined} onChange={e => setWithdrawForm(p => ({ ...p, heldAt: e.target.value }))}><option value="">Choose account</option>{viewedFund.accounts.map(a => <option key={a.name} value={a.name}>{a.name} · {cash(heldAtBalance(viewedFund, a.name))}</option>)}</select><FieldError id="fd-withdrawal-account-error" message={withdrawalIssue(!withdrawForm.heldAt, 'Choose an account.')} /></label><label>Amount<input type="number" min="0.01" step="0.01" value={withdrawForm.amount} aria-invalid={Boolean(withdrawalIssue(positiveInvalid(withdrawForm.amount), 'Enter a positive withdrawal.'))} aria-describedby={withdrawalIssue(positiveInvalid(withdrawForm.amount), 'Enter a positive withdrawal.') ? "fd-withdrawal-amount-error" : undefined} required onChange={e => setWithdrawForm(p => ({ ...p, amount: e.target.value }))}/><FieldError id="fd-withdrawal-amount-error" message={withdrawalIssue(positiveInvalid(withdrawForm.amount), 'Enter a positive withdrawal.')} /></label><label>Date<input type="date" value={withdrawForm.date} aria-invalid={Boolean(withdrawalIssue(!withdrawForm.date, 'Choose a withdrawal date.'))} aria-describedby={withdrawalIssue(!withdrawForm.date, 'Choose a withdrawal date.') ? "fd-withdrawal-date-error" : undefined} required onChange={e => setWithdrawForm(p => ({ ...p, date: e.target.value }))}/><FieldError id="fd-withdrawal-date-error" message={withdrawalIssue(!withdrawForm.date, 'Choose a withdrawal date.')} /></label><label>Note<input value={withdrawForm.note} onChange={e => setWithdrawForm(p => ({ ...p, note: e.target.value }))}/></label><button className="fd-secondary" type="submit" disabled={pending}>{pending ? "Saving…" : "Record withdrawal"}</button></form>
      </section></div>}
    </section>
  );
}
