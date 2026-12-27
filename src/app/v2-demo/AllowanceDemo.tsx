"use client";

import { useEffect, useRef, useState } from "react";
import InfoTip from "./InfoTip";
import { useV2Dialog } from "./V2DialogProvider";
import { mutationRequestBody, type PendingMutation } from "@/lib/v2-mutation-client";
import { EmptyState, LoadingSkeleton, FieldError } from "./V2UiStates";
import {
  ALLOWANCE_DEMO_STORAGE_KEY, SALARY_DEMO_STORAGE_KEY,
  buildAllowanceMonths, createAllowanceSampleExpenses, readAllowanceExpenses, readSalaryForAllowance,
  writeAllowanceExpenses, type AllowanceExpenseDemo, type SalaryForAllowance,
} from "./salary-allowance-demo";
import "./salary-demo.css";
import "./allowance-demo.css";

const php = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const money = (n: number) => php.format(n);
const amountOk = (n: number) => Number.isFinite(n) && n > 0 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const today = () => new Date().toLocaleDateString("en-CA");

export default function AllowanceDemo({ staging = false }: { staging?: boolean }) {
  const { confirm: askConfirmation } = useV2Dialog();
  const [salary, setSalary] = useState<SalaryForAllowance[]>([]);
  const [expenses, setExpenses] = useState<AllowanceExpenseDemo[]>([]);
  const [monthToAdd, setMonthToAdd] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today);
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"Physical" | "Online">("Physical");
  const [provider, setProvider] = useState("BPI");
  const [exceededSource, setExceededSource] = useState("");
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [validateForm, setValidateForm] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState(false);
  const pendingMutation = useRef<PendingMutation | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!staging) return;
    const controller = new AbortController();
    async function loadStaging() {
      try {
        const response = await fetch("/api/v2/staging/allowance", {
          cache: "no-store", credentials: "same-origin", signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load Allowance records.");
        if (controller.signal.aborted) return;
        setSalary(data.salary as SalaryForAllowance[]);
        setExpenses(data.expenses as AllowanceExpenseDemo[]);
        setLoadFailed(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setMessage(error instanceof Error ? error.message : "Could not load Allowance records.");
      } finally {
        if (!controller.signal.aborted) setLoaded(true);
      }
    }
    void loadStaging();
    return () => controller.abort();
  }, [staging]);

  useEffect(() => {
    if (staging) return;
    function load() {
      try {
        const nextSalary = readSalaryForAllowance(localStorage.getItem(SALARY_DEMO_STORAGE_KEY));
        const rawExpenses = localStorage.getItem(ALLOWANCE_DEMO_STORAGE_KEY);
        const nextExpenses = rawExpenses === null ? createAllowanceSampleExpenses() : readAllowanceExpenses(rawExpenses);
        if (rawExpenses === null) writeAllowanceExpenses(localStorage, nextExpenses);
        setSalary(nextSalary);
        setExpenses(nextExpenses);
        setMessage("");
      } catch {
        setMessage("Could not read Salary or Allowance demo data. No records have been changed.");
      }
      setLoaded(true);
    }
    load();
    const onStorage = (e: StorageEvent) => {
      if (e.key === SALARY_DEMO_STORAGE_KEY || e.key === ALLOWANCE_DEMO_STORAGE_KEY) load();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [staging]);

  const months = buildAllowanceMonths(salary, expenses);
  const selected = months.find((row) => row.month === monthToAdd);
  const parsedAmount = Number(amount);
  const exceeds = Boolean(selected && amountOk(parsedAmount) && selected.spent + parsedAmount > selected.pool + 0.001);
  const overBy = selected ? Math.max(0, Math.round((selected.spent + parsedAmount - selected.pool) * 100) / 100) : 0;

  function persist(next: AllowanceExpenseDemo[]): boolean {
    try {
      writeAllowanceExpenses(localStorage, next);
      setExpenses(next);
      setMessage("");
      setSuccess("Allowance changes saved in this browser. No database sync is configured.");
      return true;
    } catch {
      setSuccess("");
      setMessage("Allowance expense was not saved. Enable browser storage and try again.");
      return false;
    }
  }

  function loadMissingSamples() {
    const additions = createAllowanceSampleExpenses().filter(
      (sample) => !expenses.some((expense) => expense.id === sample.id)
    );
    if (additions.length === 0) {
      setMessage("All fictional example expenses are present. Existing expenses were not changed.");
      return;
    }
    if (persist([...expenses, ...additions])) {
      setMessage(additions.length + " fictional example expenses added without changing existing records.");
    }
  }

  function closeForm() {
    setValidateForm(false);
    setMonthToAdd(null);
    setName("");
    setAmount("");
    setDate(today());
    setNotes("");
    setPaymentMethod("Physical");
    setProvider("BPI");
    setExceededSource("");
  }

  async function addExpense(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidateForm(true);
    if (!monthToAdd || !selected) return;
    if (!name.trim() || !amountOk(parsedAmount) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z"))) {
      setMessage("Enter a name, a valid amount and a date.");
      return;
    }
    if (paymentMethod === "Online" && !provider.trim()) {
      setMessage("Enter an online payment provider.");
      return;
    }
    if (exceeds && !exceededSource.trim()) {
      setMessage("Explain where the amount over this month's allowance comes from.");
      return;
    }
    const next: AllowanceExpenseDemo = {
      id: Date.now() + Math.floor(Math.random() * 10000),
      month: monthToAdd,
      name: name.trim(),
      amount: Math.round(parsedAmount * 100) / 100,
      date,
      notes: notes.trim(),
      paymentMethod,
      provider: paymentMethod === "Online" ? provider.trim() : "",
      exceededSource: exceeds ? exceededSource.trim() : "",
    };
    if (staging) {
      if (pending) return;
      setPending(true);
      setMessage("");
      setSuccess("");
      try {
        const response = await fetch("/api/v2/staging/allowance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: mutationRequestBody({ ...next, id: undefined }, pendingMutation),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not save Allowance record.");
        pendingMutation.current = null;
        setSalary(result.salary as SalaryForAllowance[]);
        setExpenses(result.expenses as AllowanceExpenseDemo[]);
        setSuccess("Saved to your account.");
        closeForm();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Save failed. Reload before retrying.");
      } finally {
        setPending(false);
      }
    } else if (persist([next, ...expenses])) closeForm();
  }

  const nameError = validateForm && !name.trim() ? "Enter an expense name." : undefined;
  const amountError = validateForm && !amountOk(parsedAmount) ? "Enter a positive amount with no more than two decimal places." : undefined;
  const dateError = validateForm && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + "T00:00:00Z")))
    ? "Choose a valid expense date." : undefined;
  const providerError = validateForm && paymentMethod === "Online" && !provider.trim() ? "Enter the payment provider." : undefined;
  const sourceError = validateForm && exceeds && !exceededSource.trim() ? "Explain where the extra budget comes from." : undefined;

  async function deleteExpense(id: number) {
    const prompt = staging
      ? "Permanently delete this allowance expense? This cannot be undone."
      : "Permanently delete this allowance expense from your browser demo?";
    if (!await askConfirmation(prompt)) return;
    if (!staging) { persist(expenses.filter((e) => e.id !== id)); return; }
    if (pending) return;
    setPending(true); setMessage(""); setSuccess("");
    try {
      const response = await fetch("/api/v2/staging/allowance", {
        method: "DELETE", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete the expense.");
      setSalary(result.salary as SalaryForAllowance[]);
      setExpenses(result.expenses as AllowanceExpenseDemo[]);
      setSuccess("Selected expense deleted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Deletion failed. Reload before retrying.");
    } finally {
      setPending(false);
    }
  }

  return <div className="salary-demo allowance-demo">
    {message && <div className="salary-notice" role="alert">{message}<button type="button" onClick={() => setMessage("")}>Dismiss</button></div>}
    {success && <div className="salary-notice" role="status">{success}<button type="button" onClick={() => setSuccess("")}>Dismiss</button></div>}
    <section className="salary-panel">
      <h2 className="salary-title">Allowance expense tracker
        <InfoTip text="Each month's spending budget comes from active Salary allocations assigned to Allowance. Track purchases here; archived or deleted Salary allocations stop funding the month's pool." label="About allowance"/>
      </h2>
      <p className="salary-hint">{staging ? "Monthly budgets come from active Salary allocations in your account. Changes are saved after confirmation; permanent deletion is available for selected expenses." : "These monthly pools update when you save, archive, restore or remove Allowance allocations in Salary. All expenses stay in this browser preview, not your production database."}</p>
      {!staging && <button type="button" className="salary-secondary" onClick={loadMissingSamples}>Load missing demo expenses</button>}
    </section>
    {!loaded ? <LoadingSkeleton label="Loading Salary allocations and Allowance records" /> : staging && loadFailed ? <section className="salary-panel"><EmptyState title="Could not load Allowance" description="Check your connection or sign in again, then refresh the page." /></section> : months.length === 0 && <section className="salary-panel"><EmptyState title="No allowance budget yet" description="Allowance budgets come from active Salary allocations. Open Salary and allocate income to Allowance to create a monthly budget." /></section>}
    {!loadFailed && months.map((row) => <section className="salary-panel" key={row.month}>
      <div className="allowance-month-header">
        <div>
          <h2>{new Date(row.month + "-01T12:00:00").toLocaleDateString("en-PH", { year: "numeric", month: "long" })}</h2>
          <p className="salary-hint">Pool {money(row.pool)} · Spent {money(row.spent)}</p>
        </div>
        <div className="allowance-month-actions">
          <div className="allowance-month-remaining"><small>Remaining</small><strong className={row.remaining < 0 ? "allowance-over" : ""}>{money(row.remaining)}</strong></div>
          <button type="button" className="salary-primary" disabled={pending} onClick={() => { closeForm(); setMonthToAdd(row.month); }}>+ Add expense</button>
        </div>
      </div>
      {row.remaining < 0 && <p className="allowance-warning">Over budget by {money(-row.remaining)}. Check the source of additional spending.</p>}
      <div className="salary-records">
        {row.expenses.length === 0 && <p className="salary-empty">No expenses logged for this month.</p>}
        {row.expenses.map((expense) => <div className="salary-default-row allowance-expense-row" key={expense.id}>
          <span><strong>{expense.name} · {money(expense.amount)}</strong><small>{expense.date} · {expense.paymentMethod}{expense.provider ? " · " + expense.provider : ""}</small>
            {expense.notes && <small>{expense.notes}</small>}
            {expense.exceededSource && <small className="allowance-over">Over-budget source: {expense.exceededSource}</small>}
          </span>
          <button type="button" disabled={pending} aria-label={"Delete " + expense.name} onClick={() => void deleteExpense(expense.id)}>Delete</button>
        </div>)}
      </div>
    </section>)}
    {selected && <div className="salary-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeForm(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="allowance-expense-heading" className="salary-dialog">
        <div className="salary-dialog-head"><div><h2 id="allowance-expense-heading">Add allowance expense</h2><p>{selected.month} · Available: {money(selected.remaining)}</p></div>
          <button aria-label="Close expense form" type="button" onClick={closeForm}>×</button></div>
        <form className="salary-form" onInvalidCapture={() => setValidateForm(true)} onSubmit={addExpense}>
          <label>Expense name<input required value={name} aria-invalid={Boolean(nameError)} aria-describedby={nameError ? "allowance-name-error" : undefined} onChange={(e) => setName(e.target.value)} /><FieldError id="allowance-name-error" message={nameError} /></label>
          <div className="salary-form-grid">
            <label>Amount (₱)<input type="number" min="0.01" step="0.01" required value={amount} aria-invalid={Boolean(amountError)} aria-describedby={amountError ? "allowance-amount-error" : undefined} onChange={(e) => setAmount(e.target.value)} /><FieldError id="allowance-amount-error" message={amountError} /></label>
            <label>Date<input type="date" required value={date} aria-invalid={Boolean(dateError)} aria-describedby={dateError ? "allowance-date-error" : undefined} onChange={(e) => setDate(e.target.value)}/><FieldError id="allowance-date-error" message={dateError} /></label>
            <label>Sent via<select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value as "Physical" | "Online")}><option value="Physical">Physical</option><option value="Online">Online</option></select></label>
            {paymentMethod === "Online" && <label>Payment provider<input required value={provider} aria-invalid={Boolean(providerError)} aria-describedby={providerError ? "allowance-provider-error" : undefined} onChange={(e) => setProvider(e.target.value)}/><FieldError id="allowance-provider-error" message={providerError} /></label>}
          </div>
          <label>Notes<textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2}/></label>
          {exceeds && <div className="allowance-warning" role="alert">
            <strong>This expense exceeds your monthly allowance by {money(overBy)}.</strong>
            <label>Where is the extra money coming from?<textarea required value={exceededSource} aria-invalid={Boolean(sourceError)} aria-describedby={sourceError ? "allowance-source-error" : undefined} onChange={(e) => setExceededSource(e.target.value)} rows={2}/><FieldError id="allowance-source-error" message={sourceError} /></label>
          </div>}
          <div className="salary-dialog-actions"><button type="button" className="salary-secondary" onClick={closeForm}>Cancel</button><button type="submit" className="salary-primary" disabled={pending}>{pending ? "Saving…" : "Save expense"}</button></div>
        </form>
      </section>
    </div>}
  </div>;
}
