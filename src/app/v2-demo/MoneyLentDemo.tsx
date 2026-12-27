"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import "./money-lent-demo.css";
import { usePagination, V3Pagination } from "./V3Pagination";
import InfoTip from "./InfoTip";
import { useV2Dialog } from "./V2DialogProvider";
import { mutationRequestBody, type PendingMutation } from "@/lib/v2-mutation-client";
import { FieldError } from "./V2UiStates";
import { EmptyState, LoadingSkeleton } from "./V2UiStates";
import { applyDemoOperation, estimatedMonthlyInterest, nextMonthlyPaymentDate, roundMoney as round, type Entry, type Loan, type LoanKind, type PaymentFrequency } from "./loan-demo-math";
import { loanNextPaymentDate, semiMonthlySummary } from "./loan-payment-schedule";
import { scheduleStartAfterEdit, validateLoanEdit, type EditableLoanFields } from "./loan-edit";
import { balanceAfterTransactionDeletion, consolidationAmounts } from "@/lib/v2-loan-parity";

type Tab = "active" | "archive" | "bin";
type KindFilter = "all" | LoanKind;
type RecordMode = "principal" | "interest" | "combined" | "advance";

const php = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", minimumFractionDigits: 0, maximumFractionDigits: 2 });
const dateText = (date?: string) => date ? new Date(date + "T12:00:00").toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "—";
const dueDate = (loan: Loan) => loan.paymentFrequency === "semi_monthly"
  ? loanNextPaymentDate(loan, new Date().toISOString().slice(0, 10))
  : loan.due ?? nextMonthlyPaymentDate(loan.issued, loan.entries);
const dueText = (due?: string) => {
  if (!due) return "No scheduled due";
  const today = new Date();
  const thisMonth = today.toISOString().slice(0, 7);
  const nextMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 1))
    .toISOString().slice(0, 7);
  const month = due.slice(0, 7);
  return month < thisMonth ? "Overdue" :
    month === thisMonth ? "This month" :
    month === nextMonth ? "Next month" : "Later";
};
const initials = (name: string) => name.split(" ").filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join("");

function Icon({name}: {name:"search"|"plus"|"close"|"arrow"|"check"}) {
  const p = {
    search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
    plus:<path d="M12 5v14M5 12h14"/>,
    close:<path d="M5 5l14 14M19 5L5 19"/>,
    arrow:<path d="M5 12h14m-6-6 6 6-6 6"/>,
    check:<path d="m5 12 5 5L20 7"/>,
  };
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p[name]}</svg>;
}

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const EMPTY_NEW = { name:"", principal:"", interestRate:"0", paymentFrequency:"monthly" as PaymentFrequency, type:"to_others" as LoanKind, middleman:"", fromBalance:false, issued:localToday() };
const EMPTY_RECORD = { principal:"", interest:"", amount:"", date:localToday(), notes:"" };

export default function MoneyLentDemo({ addSignal, loans, setLoans, staging = false }: { addSignal: number; loans: Loan[]; setLoans: React.Dispatch<React.SetStateAction<Loan[]>>; staging?: boolean }) {
  const { confirm: askConfirmation } = useV2Dialog();
  const [tab,setTab] = useState<Tab>("active");
  const [kind,setKind] = useState<KindFilter>("all");
  const [search,setSearch] = useState("");
  const [sort,setSort] = useState("recent");
  const [selectedId,setSelectedId] = useState<number | null>(null);
  const [editing,setEditing] = useState(false);
  const [editForm,setEditForm] = useState<EditableLoanFields>({ name: "", middleman: "", paymentFrequency: "monthly" });
  const [editError,setEditError] = useState("");
  const [showNew,setShowNew] = useState(false);
  const [newForm,setNewForm] = useState(EMPTY_NEW);
  const [newError,setNewError] = useState("");
  function openNewLoan() {
    setNewValidated(false);
    setNewError("");
    setShowNew(true);
  }

  const [newValidated,setNewValidated] = useState(false);
  const [recordValidated,setRecordValidated] = useState(false);
  const [recordMode,setRecordMode] = useState<RecordMode>("principal");
  const [record,setRecord] = useState(EMPTY_RECORD);
  const [recordError,setRecordError] = useState("");
  const [message,setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const pendingMutation = useRef<PendingMutation | null>(null);
  const [loaded, setLoaded] = useState(!staging);
  const [loadFailed, setLoadFailed] = useState(false);
  const [consolidating, setConsolidating] = useState(false);
  const [consolidationIds, setConsolidationIds] = useState<number[]>([]);
  const [consolidatedName, setConsolidatedName] = useState("");
  const [consolidatedRate, setConsolidatedRate] = useState("0");
  const [demoSources, setDemoSources] = useState<Record<number, Loan[]>>({});

  useEffect(() => {
    if (!staging) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/v2/staging/money-lent", {
          credentials: "same-origin", cache: "no-store", signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load Money Lent.");
        if (controller.signal.aborted) return;
        setLoans(data.loans as Loan[]);
        setLoadFailed(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setMessage(error instanceof Error ? error.message : "Money Lent unavailable.");
      } finally {
        if (!controller.signal.aborted) setLoaded(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [staging, setLoans]);

  async function saveStaging(action: object): Promise<boolean> {
    if (pending) return false;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch("/api/v2/staging/money-lent", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: mutationRequestBody(action, pendingMutation),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Money Lent save failed.");
      pendingMutation.current = null;
      setLoans(result.loans as Loan[]);
      setMessage("Saved to your account.");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Save failed. Reload before retrying.");
      return false;
    } finally {
      setPending(false);
    }
  }

  useEffect(() => {
    if (addSignal === 0) return;
    const timer = window.setTimeout(() => { setNewValidated(false); setNewError(""); setShowNew(true); }, 0);
    return () => window.clearTimeout(timer);
  }, [addSignal]);

  const loanNameError = newValidated && !newForm.name.trim() ? "Enter a borrower or loan name." : undefined;
  const loanAmountError = newValidated && (!newForm.principal.trim() || !Number.isFinite(Number(newForm.principal)) || Number(newForm.principal) <= 0)
    ? "Enter a principal greater than zero." : undefined;
  const loanRateError = newValidated && (!Number.isFinite(Number(newForm.interestRate)) || Number(newForm.interestRate) < 0 || Number(newForm.interestRate) > 100)
    ? "Enter an interest rate between 0% and 100%." : undefined;
  const loanDateError = newValidated && !newForm.issued ? "Choose a loan date." : undefined;
  const transactionError = (value: string, field: "principal" | "interest" | "amount") => {
    if (!recordValidated) return undefined;
    const amount = Number(value);
    if (!value.trim() || !Number.isFinite(amount) || amount <= 0) return "Enter a positive " + (field === "amount" ? "principal advance." : field + " amount.");
    if (field === "principal" && selectedId !== null) {
      const loan = loans.find((item) => item.id === selectedId);
      if (loan && amount > loan.balance) return "Principal payment cannot exceed the outstanding balance.";
    }
    return undefined;
  };
  const transactionDateError = recordValidated && !record.date ? "Choose the transaction date." : undefined;

  const active = useMemo(()=>loans.filter(l=>l.status==="active"),[loans]);
  const shown = useMemo(()=>{
    const subset=loans.filter(l=>
      (tab==="active" ? l.status==="active" : tab==="archive" ? l.status==="completed" : l.status==="trashed"||l.status==="archived") &&
      (kind==="all" || l.type===kind) &&
      (!search.trim() || (l.name+" "+(l.middleman||"")).toLowerCase().includes(search.toLowerCase().trim()))
    );
    return subset.sort((a,b)=>sort==="balance" ? b.balance-a.balance : sort==="name" ? a.name.localeCompare(b.name) : b.issued.localeCompare(a.issued));
  },[loans,tab,kind,search,sort]);
  const loanPage = usePagination(shown, 5);
  const selected=loans.find(l=>l.id===selectedId) ?? null;
  const txPage = usePagination(selected?.entries ?? [], 5);
  const semiSchedule = selected?.paymentFrequency === "semi_monthly" ? semiMonthlySummary(selected, new Date().toISOString().slice(0, 10)) : null;
  const outstanding=active.reduce((s,l)=>s+l.balance,0);
  const principal=active.reduce((s,l)=>s+l.principal,0);
  const interest=active.reduce((s,l)=>s+l.interestEarned,0);
  const current = new Date();
  const thisMonth = current.toISOString().slice(0, 7);
  const nextMonth = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + 1, 1))
    .toISOString().slice(0, 7);
  const dueThisMonthLoans = active.filter(l => dueDate(l).slice(0, 7) === thisMonth);
  const dueNextMonthLoans = active.filter(l => dueDate(l).slice(0, 7) === nextMonth);
  const dueNow=dueThisMonthLoans.length;
  const dueNext=dueNextMonthLoans.length;
  const expectedThisMonth=round(dueThisMonthLoans.reduce((total,loan)=>total+estimatedMonthlyInterest(loan),0));
  const expectedNextMonth=round(dueNextMonthLoans.reduce((total,loan)=>total+estimatedMonthlyInterest(loan),0));

  async function addLoan(event: React.FormEvent<HTMLFormElement>){
    event.preventDefault();setNewError("");setNewValidated(true);
    const amount=Number(newForm.principal),rate=Number(newForm.interestRate);
    if(!newForm.name.trim()||!Number.isFinite(amount)||amount<=0||!Number.isFinite(rate)||rate<0||rate>100){
      setNewError("Enter a borrower/name, a positive principal, and an interest rate from 0–100%.");return;
    }
    const entry:Loan={id:Math.max(0,...loans.map(l=>l.id))+1,name:newForm.name.trim(),middleman:newForm.middleman.trim()||undefined,type:newForm.type,status:"active",initialPrincipal:round(amount),principal:round(amount),balance:round(amount),interestRate:rate,paymentFrequency:newForm.paymentFrequency,interestScheduleStart:newForm.paymentFrequency==="semi_monthly"?newForm.issued:undefined,interestEarned:0,fromBalance:newForm.fromBalance,issued:newForm.issued,due:newForm.paymentFrequency==="monthly"?nextMonthlyPaymentDate(newForm.issued):undefined,entries:[]};
    if (staging) {
      if (await saveStaging({
        action: "create", name: entry.name, principal: entry.principal,
        interestRate: entry.interestRate, paymentFrequency: entry.paymentFrequency, type: entry.type,
        middleman: entry.middleman ?? "", issued: entry.issued,
        fromBalance: entry.fromBalance,
      })) {
        setNewValidated(false); setShowNew(false); setTab("active");
        setKind("all"); setSearch(""); setNewForm(EMPTY_NEW);
      }
    } else {
      setLoans(prev=>[entry,...prev]);setNewValidated(false);setShowNew(false);setTab("active");setKind("all");setSearch("");setNewForm(EMPTY_NEW);
      setMessage("Sample loan added. From Balance creates a linked expense in the Funds demo; bank balances remain independent.");
    }
  }

  function openDetails(id: number) {
    setEditing(false);
    setRecordValidated(false);
    setSelectedId(id);
    setRecord(EMPTY_RECORD);
    setRecordMode("principal");
    setRecordError("");
  }

  async function recordOperation(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRecordError("");
    setRecordValidated(true);
    if (!selected) return;
    const principal = recordMode === "principal" || recordMode === "combined" ? Number(record.principal) : 0;
    const interest = recordMode === "interest" || recordMode === "combined" ? Number(record.interest) : 0;
    const amount = Number(record.amount);

    if (recordMode === "combined" && (principal <= 0 || interest <= 0)) {
      setRecordError("For a combined payment, enter both a principal amount and an interest amount.");
      return;
    }
    try {
      const updated = applyDemoOperation(selected, recordMode === "advance"
        ? { kind:"advance", amount, date:record.date, notes:record.notes }
        : { kind:"payment", principal, interest, date:record.date, notes:record.notes });
      if (staging) {
        const operation = recordMode === "advance"
          ? { kind: "advance" as const, amount, date: record.date, notes: record.notes }
          : { kind: "payment" as const, principal, interest, date: record.date, notes: record.notes };
        if (await saveStaging({ action: "operation", id: selected.id, operation })) {
          setRecord(EMPTY_RECORD);
          setRecordValidated(false);
        }
      } else {
        setLoans(prev => prev.map(loan => loan.id === selected.id ? updated : loan));
        setRecord(EMPTY_RECORD);
        setRecordValidated(false);
        setMessage(recordMode === "advance"
          ? "Additional principal recorded in sample data; both principal advanced and outstanding balance increased."
          : "Sample payment recorded. Only the principal portion reduced the balance; interest was tracked separately.");
      }
    } catch (error) {
      setRecordError(error instanceof Error ? error.message : "Please check the amounts.");
    }
  }

  async function toggleFundsLink() {
    if (!selected) return;
    if (staging) {
      await saveStaging({ action: "toggle-funds-link", id: selected.id });
      return;
    }
    setLoans(prev => prev.map(loan => loan.id === selected.id ? { ...loan, fromBalance: !loan.fromBalance } : loan));
    setMessage("From Balance link updated. The linked Funds expense updates in the same demo session; bank balances remain independent.");
  }

  async function changeLoanStatus(status: Loan["status"]) {
    if (!selected) return;
    if (status === "completed" && selected.balance !== 0) {
      setMessage("A loan can only be marked completed when its outstanding principal is zero.");
      return;
    }
    if (status === "archived" && !await askConfirmation("Archive this loan and its linked Funds expense?")) return;
    if (status === "trashed" && !await askConfirmation("Move this loan and its linked Funds expense to the Bin?")) return;
    if (staging) {
      await saveStaging({ action: "status", id: selected.id, status });
    } else {
      setLoans(prev => prev.map(loan => loan.id === selected.id ? { ...loan, status } : loan));
      setMessage("Loan status changed to " + status + ". Linked Funds records have the same status.");
    }
  }

  async function permanentlyDeleteLoan() {
    if (!selected || selected.status !== "trashed") return;
    if (!await askConfirmation(staging
      ? "Permanently delete this loan, its transactions, and linked Funds expense? This cannot be undone."
      : "Permanently delete this demo loan and its history? This cannot be undone.")) return;
    if (staging) {
      if (await saveStaging({ action: "delete", id: selected.id })) setSelectedId(null);
    } else {
      setLoans((prev) => prev.filter((loan) => loan.id !== selected.id));
      setSelectedId(null);
    }
  }

  function openEditLoan() {
    if (!selected || selected.status !== "active" || selected.consolidated) return;
    setEditForm({
      name: selected.name,
      middleman: selected.middleman ?? "",
      paymentFrequency: selected.paymentFrequency ?? "monthly",
    });
    setEditError("");
    setEditing(true);
  }

  async function saveLoanEdits(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || selected.status !== "active" || selected.consolidated || pending) return;
    setEditError("");
    let changes: EditableLoanFields;
    try {
      changes = validateLoanEdit(editForm);
    } catch (error) {
      setEditError(error instanceof Error ? error.message : "Enter valid loan details.");
      return;
    }
    const currentFrequency = selected.paymentFrequency ?? "monthly";
    if (changes.paymentFrequency !== currentFrequency) {
      const description = changes.paymentFrequency === "semi_monthly"
        ? "Start two interest cutoffs (15th and month-end) from today? Earlier months will not be back-billed and existing payments will remain unchanged."
        : "Return to monthly interest payments? Previous transactions remain unchanged, but the semi-monthly unpaid estimate will stop being displayed.";
      if (!await askConfirmation(description)) return;
    }
    if (staging) {
      if (!await saveStaging({ action: "edit", id: selected.id, ...changes })) return;
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setLoans((items) => items.map((loan) => {
        if (loan.id !== selected.id) return loan;
        const changedFrequency = (loan.paymentFrequency ?? "monthly") !== changes.paymentFrequency;
        return {
          ...loan,
          name: changes.name,
          middleman: changes.middleman || undefined,
          paymentFrequency: changes.paymentFrequency,
          interestScheduleStart: scheduleStartAfterEdit(
            loan.paymentFrequency ?? "monthly", loan.interestScheduleStart, changes.paymentFrequency, today,
          ),
          due: changedFrequency ? (changes.paymentFrequency === "semi_monthly"
            ? undefined : nextMonthlyPaymentDate(loan.issued, loan.entries)) : loan.due,
        };
      }));
      setMessage("Sample loan details updated.");
    }
    setEditing(false);
  }

  async function changeLoanType() {
    if (!selected || selected.status !== "active") return;
    const loanType: LoanKind = selected.type === "to_self" ? "to_others" : "to_self";
    if (!await askConfirmation("Change this loan to " + (loanType === "to_self" ? "To Self" : "To Others") + "?")) return;
    if (staging) {
      await saveStaging({ action: "change-type", id: selected.id, loanType });
    } else {
      setLoans((items) => items.map((loan) =>
        loan.id === selected.id ? { ...loan, type: loanType } : loan));
    }
  }

  async function deleteSavedTransaction(entry: Entry, index: number) {
    if (!selected || selected.status !== "active") return;
    if (!await askConfirmation("Remove this recorded transaction and correct the loan balances?")) return;
    if (staging) {
      if (entry.id === undefined) {
        setMessage("Refresh this loan to load saved transaction IDs before correcting records.");
        return;
      }
      await saveStaging({ action: "delete-transaction", id: selected.id, transactionId: entry.id });
    } else {
      try {
        const corrected = balanceAfterTransactionDeletion({
          principal: selected.principal, remainingBalance: selected.balance,
        }, entry);
        setLoans((items) => items.map((loan) => loan.id === selected.id ? {
          ...loan, principal: corrected.principal, balance: corrected.remainingBalance,
          interestEarned: entry.type === "interest_payment"
            ? round(loan.interestEarned - entry.amount) : loan.interestEarned,
          entries: loan.entries.filter((_, itemIndex) => itemIndex !== index),
          due: undefined,
        } : loan));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Unable to remove this transaction.");
      }
    }
  }

  async function consolidateSelected(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selectedLoans = loans.filter((loan) => consolidationIds.includes(loan.id));
    try {
      if (selectedLoans.some((loan) => loan.paymentFrequency === "semi_monthly")) throw new Error("Set semi-monthly loans to Monthly before consolidating.");
      const totals = consolidationAmounts(selectedLoans.map((loan) => ({
        id: loan.id, status: loan.status, loanType: loan.type,
        principal: loan.principal, remainingBalance: loan.balance,
        fromBalance: loan.fromBalance,
      })));
      const name = consolidatedName.trim();
      const rate = Number(consolidatedRate);
      if (!name || name.length > 120 || !Number.isFinite(rate) || rate < 0 || rate > 100) {
        throw new Error("Enter a group name and monthly interest rate from 0% to 100%.");
      }
      if (staging) {
        if (!(await saveStaging({ action: "consolidate", ids: consolidationIds, name, interestRate: rate }))) return;
      } else {
        const id = Math.max(0, ...loans.map((loan) => loan.id)) + 1;
        const issued = [...selectedLoans].sort((a, b) => a.issued.localeCompare(b.issued))[0].issued;
        const grouped: Loan = {
          id, name, type: selectedLoans[0].type, status: "active",
          principal: totals.principal, initialPrincipal: totals.principal, balance: totals.remainingBalance,
          interestRate: rate, interestEarned: round(selectedLoans.reduce((sum, loan) => sum + loan.interestEarned, 0)),
          fromBalance: totals.fromBalance, issued, consolidated: true, canUnconsolidate: true,
          entries: selectedLoans.flatMap((loan) => loan.entries),
        };
        setDemoSources((map) => ({ ...map, [id]: selectedLoans }));
        setLoans((items) => [grouped, ...items.map((loan) =>
          consolidationIds.includes(loan.id)
            ? { ...loan, status: "archived" as const, name: "[Consolidated] " + loan.name } : loan)]);
      }
      setConsolidating(false);
      setConsolidationIds([]);
      setConsolidatedName("");
      setConsolidatedRate("0");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not group the selected loans.");
    }
  }

  async function undoConsolidation() {
    if (!selected || !selected.consolidated) return;
    if (!await askConfirmation("Restore original loans and their transactions? This removes the grouped loan.")) return;
    if (staging) {
      if (await saveStaging({ action: "unconsolidate", id: selected.id })) setSelectedId(null);
    } else {
      const sources = demoSources[selected.id];
      if (!sources || sources.reduce((sum, loan) => sum + loan.entries.length, 0) !== selected.entries.length) {
        setMessage("Remove new transactions before restoring this group.");
        return;
      }
      const ids = new Set(sources.map((loan) => loan.id));
      setLoans((items) => items.filter((loan) => loan.id !== selected.id).map((loan) =>
        ids.has(loan.id) ? sources.find((source) => source.id === loan.id)! : loan));
      setSelectedId(null);
    }
  }

  return <div className="buta-lent">
    {staging && !loaded && <LoadingSkeleton label="Loading Money Lent records" />}
    {staging && loadFailed && <EmptyState title="Could not load loans" description="Check your connection or sign in again, then reload the page." />}
    {message&&<div role="status" className="buta-lent-alert"><Icon name="check"/>{message}<button type="button" onClick={()=>setMessage("")} aria-label="Dismiss message"><Icon name="close"/></button></div>}

    <div className="buta-lent-highlights">
      <div className="buta-panel buta-lent-stat"><span>Total money lent</span><strong>{php.format(principal)}</strong><small>Active loans · including additional principal</small></div>
      <div className="buta-panel buta-lent-stat buta-lent-primary"><span>Outstanding balance</span><strong>{php.format(outstanding)}</strong><small>Across {active.length} active loans</small></div>
      <div className="buta-panel buta-lent-stat"><span>Interest collected</span><strong>{php.format(interest)}</strong><small>Sample interest records</small></div>
      <div className="buta-panel buta-lent-stat buta-lent-upcoming">
        <span>Upcoming payments</span>
        <strong>{dueNow+dueNext} <span className="buta-lent-loan-unit">loans</span></strong>
        <div className="buta-lent-due-estimates">
          <div><span>This month ({dueNow})</span><strong>{php.format(expectedThisMonth)}</strong></div>
          <div><span>Next month ({dueNext})</span><strong>{php.format(expectedNextMonth)}</strong></div>
        </div>
        <small>Estimated interest only · excludes principal installments</small>
      </div>
    </div>

    <section className="buta-panel buta-lent-panel" aria-labelledby="buta-loan-list-title">
      <div className="buta-lent-panel-head">
        <div><h2 id="buta-loan-list-title">Loan portfolio <InfoTip text="Review principal, repayment history and archived accounts in this section."/></h2><p>Review balances, interest, and repayment activity.</p></div>
        <button type="button" className="buta-lent-add" disabled={pending || active.length < 2 || (staging && loadFailed)} onClick={() => { setConsolidating(true); setConsolidationIds([]); }}>Consolidate loans</button>
        <button type="button" className="buta-lent-add" disabled={pending || (staging && loadFailed)} onClick={()=>openNewLoan()}><Icon name="plus"/> {staging ? "Add loan" : "Add sample loan"}</button>
      </div>
      <div className="buta-lent-tabs" role="tablist" aria-label="Loan status">
        {([["active","Active"],["archive","Completed"],["bin","Bin"]] as const).map(([key,label])=>
          <button key={key} type="button" role="tab" aria-selected={tab===key} className={tab===key?"selected":""} onClick={()=>setTab(key)}>{label}<span>{loans.filter(l=>key==="active"?l.status==="active":key==="archive"?l.status==="completed":l.status==="trashed"||l.status==="archived").length}</span></button>
        )}
      </div>
      <div className="buta-lent-toolbar">
        <label className="buta-lent-search"><Icon name="search"/><span className="sr-only">Search borrower or middleman</span><input type="search" placeholder="Search borrower or middleman" value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <div className="buta-lent-filters" role="group" aria-label="Loan type">
          {([["all","All"],["to_others","To others"],["to_self","To self"]] as const).map(([key,label])=>
            <button key={key} type="button" aria-pressed={kind===key} className={kind===key?"selected":""} onClick={()=>setKind(key)}>{label}</button>
          )}
        </div>
        <label className="buta-lent-sort"><span className="buta-lent-sort-width" aria-hidden="true">{sort === "balance" ? "Highest balance" : sort === "name" ? "Name A–Z" : "Newest first"}</span><select aria-label="Sort loans" value={sort} onChange={e=>setSort(e.target.value)}><option value="recent">Newest first</option><option value="balance">Highest balance</option><option value="name">Name A–Z</option></select><svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg></label>
      </div>
      {shown.length ? <>
        <div className="buta-lent-table-wrap">
          <table className="buta-lent-table"><thead><tr><th scope="col">Borrower / loan</th><th scope="col">Type</th><th scope="col">Principal</th><th scope="col">Outstanding</th><th scope="col">Interest</th><th scope="col">Next payment</th><th scope="col"><span className="sr-only">Details</span></th></tr></thead>
            <tbody>{loanPage.pageItems.map(l=><tr key={l.id}>
              <td><span className="buta-lent-person"><span className="buta-lent-initial">{initials(l.name)}</span><span><strong>{l.name}</strong><small>{l.middleman&&l.middleman!=="Direct"?"via "+l.middleman+" · ":""}Since {dateText(l.issued)}</small></span></span></td>
              <td><span className={"buta-lent-type "+(l.type==="to_self"?"self":"")}>{l.type==="to_self"?"To self":"To others"}</span></td>
              <td>{php.format(l.principal)}</td><td className="buta-lent-amount">{php.format(l.balance)}</td>
              <td>{l.interestRate?l.interestRate+"% / mo.":"No interest"}</td>
              <td><span className="buta-lent-due">{dueText(dueDate(l))}</span><small className="buta-lent-cell-sub">{dateText(dueDate(l))}</small></td>
              <td><button type="button" className="buta-lent-details" onClick={()=>openDetails(l.id)}>Details <Icon name="arrow"/></button></td>
            </tr>)}</tbody>
          </table>
        </div>
        <div className="buta-lent-mobile-list">{loanPage.pageItems.map(l=><article key={l.id} className="buta-lent-mobile-card">
          <div className="buta-lent-mobile-top"><span className="buta-lent-person"><span className="buta-lent-initial">{initials(l.name)}</span><span><strong>{l.name}</strong><small>{l.type==="to_self"?"To self":"To others"} · {dateText(l.issued)}</small></span></span><span className="buta-lent-due">{dueText(dueDate(l))}</span></div>
          <div className="buta-lent-mobile-amount"><span>Outstanding</span><strong>{php.format(l.balance)}</strong></div>
          <div className="buta-lent-mobile-meta"><span>Principal {php.format(l.principal)}</span><span>{l.interestRate?l.interestRate+"% / month":"No interest"}</span></div>
          <button type="button" className="buta-lent-mobile-open" onClick={()=>openDetails(l.id)}>View loan details <Icon name="arrow"/></button>
        </article>)}</div>
        <V3Pagination
          page={loanPage.page}
          totalPages={loanPage.totalPages}
          pageSize={loanPage.pageSize}
          totalItems={loanPage.totalItems}
          onPageChange={loanPage.setPage}
          onPageSizeChange={loanPage.setPageSize}
        />
      </> : <EmptyState title={search.trim() || kind !== "all" ? "No matching loans" : "No loans in this section"} description={search.trim() || kind !== "all" ? "Try another name or loan type. Your existing records have not been removed." : tab === "active" ? "Add a sample loan to begin tracking repayments." : "Loans moved to this section will appear here."} action={search.trim() || kind !== "all" ? { label: "Clear search and type filter", onClick: () => { setSearch(""); setKind("all"); } } : tab === "active" ? { label: "New loan", onClick: () => openNewLoan() } : undefined} />}
    </section>

    {selected&&<div className="buta-lent-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setSelectedId(null);}}>
      <section role="dialog" aria-modal="true" aria-labelledby="buta-selected-loan" className="buta-lent-drawer">
        <div className="buta-lent-drawer-head"><div><small>{staging ? "LOAN DETAILS" : "LOAN DETAILS · DEMO"}</small><h2 id="buta-selected-loan">{selected.name}</h2></div><div className="buta-lent-header-actions">{selected.status === "active" && !selected.consolidated && <button type="button" className="buta-lent-edit-trigger" disabled={pending} onClick={openEditLoan}>Edit loan</button>}<button type="button" className="buta-lent-header-close" aria-label="Close loan details" onClick={()=>setSelectedId(null)}><Icon name="close"/></button></div></div>
        <div className="buta-lent-drawer-scroll">
          <div className="buta-lent-balance"><span>Remaining principal</span><strong>{php.format(selected.balance)}</strong><div className="buta-lent-progress"><span style={{width: Math.max(0,Math.min(100,(selected.principal-selected.balance)/selected.principal*100))+"%"}}/></div><small>{Math.round((selected.principal-selected.balance)/selected.principal*100)}% of principal repaid</small></div>
          <dl className="buta-lent-detail-grid">
            <div><dt>Initial principal</dt><dd>{php.format(selected.initialPrincipal)}</dd></div>
            <div><dt>Total principal advanced</dt><dd>{php.format(selected.principal)}</dd></div>
            <div><dt>Monthly interest rate</dt><dd>{selected.interestRate?selected.interestRate+"%":"No interest"}</dd></div>
            <div><dt>Payment frequency</dt><dd>{selected.paymentFrequency === "semi_monthly" ? "Semi-monthly (15th / month-end)" : "Monthly"}</dd></div>
            <div><dt>Estimated monthly interest</dt><dd>{php.format(estimatedMonthlyInterest(selected))}</dd></div>
            {semiSchedule && <>
              <div><dt>Estimated first / second cutoff</dt><dd>{php.format(semiSchedule.firstInstallment)} / {php.format(semiSchedule.secondInstallment)}</dd></div>
              <div><dt>Interest received this month</dt><dd>{php.format(semiSchedule.interestPaidThisMonth)}</dd></div>
              <div><dt>Unpaid scheduled interest (to date)</dt><dd>{php.format(semiSchedule.unpaidInterest)}</dd></div>
              <div><dt>Remaining interest this month (estimate)</dt><dd>{php.format(semiSchedule.remainingThisMonth)}</dd></div>
              <div><dt>Semi-monthly schedule effective</dt><dd>{dateText(selected.interestScheduleStart ?? selected.issued)}</dd></div>
            </>}
            <div><dt>Interest collected</dt><dd>{php.format(selected.interestEarned)}</dd></div>
            <div><dt>Next payment</dt><dd>{dateText(dueDate(selected))}</dd></div>
            <div><dt>Loan type</dt><dd>{selected.type==="to_self"?"To self":"To others"}</dd></div>
            <div><dt>From Balance (Funds link)</dt><dd>{selected.fromBalance?"Yes — linked":"No — not linked"}</dd></div>
            <div><dt>Status</dt><dd>{selected.status==="active"?"Active":selected.status==="completed"?"Completed":selected.status==="archived"?"Archived":"In bin"}</dd></div>
          </dl>
          {selected.status === "active" && <div className="buta-lent-funds-link"><span><strong>Loan type</strong><small>Change this loan between To Others and To Self without changing its financial balance.</small></span><button type="button" disabled={pending} onClick={() => void changeLoanType()}>Mark as {selected.type === "to_self" ? "To Others" : "To Self"}</button></div>}
          {selected.consolidated && <div className="buta-lent-funds-link"><span><strong>Consolidated loan</strong><small>{selected.canUnconsolidate ? "Original loans can be restored." : "Remove any new payments before restoring original loans."}</small></span><button type="button" disabled={pending || !selected.canUnconsolidate} onClick={() => void undoConsolidation()}>Unconsolidate</button></div>}
          <div className="buta-lent-funds-link"><span><strong>From Balance</strong><small>{staging ? "A linked Funds expense mirrors the loan's outstanding principal and status. Interest does not change its amount and bank balances are not debited." : "Mirrors the loan’s outstanding principal and status in Funds within this demo. Interest does not reduce the Funds expense; no bank balance is debited."}</small></span><button type="button" onClick={toggleFundsLink} disabled={pending} aria-pressed={selected.fromBalance}>{selected.fromBalance?"Linked to Funds":"Not linked"} · Change</button></div>
          <div className="buta-lent-funds-link"><span><strong>Loan lifecycle</strong><small>Completion requires zero outstanding principal. Restoring from Bin also updates linked Funds records.</small></span><div className="buta-lent-status-actions">{selected.status==="active"&&<button type="button" disabled={selected.balance!==0} onClick={()=>changeLoanStatus("completed")}>Mark completed</button>}{(selected.status==="archived"||selected.status==="completed"||selected.status==="trashed")&&<button type="button" onClick={()=>changeLoanStatus("active")}>Reopen loan</button>}
          {selected.status!=="trashed"&&<button type="button" disabled={pending} onClick={()=>void changeLoanStatus("trashed")}>Move to Bin</button>}
          {selected.status==="trashed"&&<button type="button" disabled={pending} onClick={()=>void permanentlyDeleteLoan()}>Delete permanently</button>}</div></div>
          <h3 className="buta-lent-history-title">Recent transactions</h3>
          {selected.entries.length ? <><div className="buta-lent-history">{txPage.pageItems.map((entry,index)=><div key={entry.id ?? entry.date + index}><span><strong>{entry.type==="principal_payment"?"Principal repayment":entry.type==="interest_payment"?"Interest payment":"Additional principal"}</strong><small>{dateText(entry.date)}{entry.notes?" · "+entry.notes:""}</small></span><b>{php.format(entry.amount)}</b>{selected.status === "active" && <button type="button" disabled={pending} onClick={() => void deleteSavedTransaction(entry, index)} aria-label={"Remove " + entry.type + " from " + entry.date}>Remove</button>}</div>)}</div><V3Pagination page={txPage.page} totalPages={txPage.totalPages} pageSize={txPage.pageSize} totalItems={txPage.totalItems} onPageChange={txPage.setPage} onPageSizeChange={txPage.setPageSize} /></> : <p className="buta-lent-no-history">{staging ? "No transactions recorded yet." : "No sample transactions yet."}</p>}
          {selected.status==="active"&&<form className="buta-lent-payment" onInvalidCapture={() => setRecordValidated(true)} onSubmit={recordOperation}>
            <h3>Record a transaction</h3>
            <p>Choose how to apply the amount. Only principal repayments reduce outstanding balance. Interest-only payments leave principal untouched. Semi-monthly interest is still based on the monthly rate, with 15th and month-end cutoffs.</p>
            <fieldset className="buta-lent-modes">
              <legend>Transaction type</legend>
              {([["principal","Principal payment"],["interest","Interest only"],["combined","Principal + interest"],["advance","Add principal"]] as const).map(([mode,label])=>
                <label key={mode} className={recordMode===mode?"active":""}>
                  <input type="radio" name="demo-transaction-type" value={mode} checked={recordMode===mode} onChange={()=>{setRecordMode(mode);setRecordError("");}} />
                  {label}
                </label>
              )}
            </fieldset>
            {(recordMode==="principal"||recordMode==="combined")&&<label htmlFor="buta-demo-principal">Principal payment (PHP)
              <div className="buta-lent-input-prefix"><span>₱</span><input id="buta-demo-principal" type="number" min="0.01" step="0.01" max={selected.balance} value={record.principal} aria-invalid={Boolean(transactionError(record.principal, "principal"))} aria-describedby={transactionError(record.principal, "principal") ? "loan-principal-error" : undefined} onChange={e=>setRecord(v=>({...v,principal:e.target.value}))} placeholder="0.00" required/></div><FieldError id="loan-principal-error" message={transactionError(record.principal, "principal")} />
            </label>}
            {(recordMode==="interest"||recordMode==="combined")&&semiSchedule&&<div className="buta-lent-suggested-interest"><span>{semiSchedule.unpaidInterest > 0 ? "Unpaid interest due" : "Next scheduled interest installment"}: <strong>{php.format(semiSchedule.unpaidInterest > 0 ? semiSchedule.unpaidInterest : (semiSchedule.nextDue.endsWith("-15") ? semiSchedule.firstInstallment : semiSchedule.secondInstallment))}</strong></span><button type="button" disabled={pending || selected.interestRate === 0} onClick={() => setRecord(value => ({...value,interest:String(semiSchedule.unpaidInterest > 0 ? semiSchedule.unpaidInterest : (semiSchedule.nextDue.endsWith("-15") ? semiSchedule.firstInstallment : semiSchedule.secondInstallment))}))}>Use amount</button></div>}
            {(recordMode==="interest"||recordMode==="combined")&&<label htmlFor="buta-demo-interest">Interest payment (PHP)
              <div className="buta-lent-input-prefix"><span>₱</span><input id="buta-demo-interest" type="number" min="0.01" step="0.01" value={record.interest} aria-invalid={Boolean(transactionError(record.interest, "interest"))} aria-describedby={transactionError(record.interest, "interest") ? "loan-interest-error" : undefined} onChange={e=>setRecord(v=>({...v,interest:e.target.value}))} placeholder="0.00" required/></div><FieldError id="loan-interest-error" message={transactionError(record.interest, "interest")} />
            </label>}
            {recordMode==="advance"&&<label htmlFor="buta-demo-advance">Additional principal (PHP)
              <div className="buta-lent-input-prefix"><span>₱</span><input id="buta-demo-advance" type="number" min="0.01" step="0.01" value={record.amount} aria-invalid={Boolean(transactionError(record.amount, "amount"))} aria-describedby={transactionError(record.amount, "amount") ? "loan-advance-error" : undefined} onChange={e=>setRecord(v=>({...v,amount:e.target.value}))} placeholder="0.00" required/></div><FieldError id="loan-advance-error" message={transactionError(record.amount, "amount")} />
            </label>}
            {recordMode==="combined"&&<p className="buta-lent-payment-preview">Total received: <strong>{php.format(round((Number(record.principal)||0)+(Number(record.interest)||0)))}</strong></p>}
            <label htmlFor="buta-demo-transaction-date">Transaction date
              <input id="buta-demo-transaction-date" type="date" required value={record.date} aria-invalid={Boolean(transactionDateError)} aria-describedby={transactionDateError ? "loan-transaction-date-error" : undefined} onChange={e=>setRecord(v=>({...v,date:e.target.value}))}/><FieldError id="loan-transaction-date-error" message={transactionDateError} />
            </label>
            <label htmlFor="buta-demo-transaction-notes">Notes (optional)
              <input id="buta-demo-transaction-notes" type="text" maxLength={120} value={record.notes} onChange={e=>setRecord(v=>({...v,notes:e.target.value}))} placeholder="Payment reference or details"/>
            </label>
            {recordMode==="advance"&&<p className="buta-lent-help">Additional principal increases both total principal advanced and remaining loan balance. It is not a repayment.</p>}
            {recordError&&<p role="alert" className="buta-lent-error">{recordError}</p>}
            <button type="submit" className="buta-lent-save" disabled={pending}>{pending ? "Saving…" : recordMode==="advance" ? (staging ? "Add principal" : "Add sample principal") : (staging ? "Record payment" : "Record sample payment")}</button>
          </form>}
        </div>
      </section>
    </div>}

    {consolidating && <div className="buta-lent-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setConsolidating(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="buta-consolidate-title" className="buta-lent-new-modal">
        <div className="buta-lent-drawer-head"><div><small>LOAN PORTFOLIO</small><h2 id="buta-consolidate-title">Consolidate loans</h2></div><button type="button" aria-label="Close consolidation" onClick={() => setConsolidating(false)}><Icon name="close"/></button></div>
        <form className="buta-lent-new-form" onSubmit={(event) => void consolidateSelected(event)}>
          <p>Choose at least two active monthly loans of the same type. Semi-monthly loans must be switched back to Monthly before consolidation. The original loans and their history remain recoverable. Loans linked to Salary allocations must be resolved separately.</p>
          <fieldset><legend>Loans to consolidate</legend>
            {active.map((loan) => <label key={loan.id} className="buta-lent-checkbox"><input type="checkbox" checked={consolidationIds.includes(loan.id)}
              onChange={(event) => setConsolidationIds((ids) => event.target.checked ? [...ids, loan.id] : ids.filter((id) => id !== loan.id))} />
              <span>{loan.name} · {loan.type === "to_self" ? "To Self" : "To Others"} · {php.format(loan.balance)}</span>
            </label>)}
          </fieldset>
          <label>Grouped loan name<input type="text" maxLength={120} required value={consolidatedName} onChange={(event) => setConsolidatedName(event.target.value)} /></label>
          <label>Monthly interest rate (%)<input type="number" min="0" max="100" step="0.01" required value={consolidatedRate} onChange={(event) => setConsolidatedRate(event.target.value)} /></label>
          <button type="submit" className="buta-lent-save" disabled={pending || consolidationIds.length < 2}>{pending ? "Saving…" : "Consolidate selected loans"}</button>
        </form>
      </section>
    </div>}

    {editing && selected && <div className="buta-lent-overlay" onMouseDown={event => { if (event.target === event.currentTarget && !pending) setEditing(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="buta-edit-loan-title" className="buta-lent-new-modal">
        <div className="buta-lent-drawer-head">
          <div><small>LOAN PORTFOLIO</small><h2 id="buta-edit-loan-title">Edit loan</h2></div>
          <button type="button" aria-label="Close loan editor" disabled={pending} onClick={() => setEditing(false)}><Icon name="close"/></button>
        </div>
        <form className="buta-lent-new-form" onSubmit={event => void saveLoanEdits(event)}>
          <p>Update an existing loan without changing its principal, monthly interest rate, or payment history.</p>
          <label htmlFor="buta-edit-loan-name">Borrower or loan name
            <input id="buta-edit-loan-name" autoFocus type="text" required maxLength={100} value={editForm.name}
              onChange={event => setEditForm(value => ({...value, name: event.target.value}))}/>
          </label>
          <label htmlFor="buta-edit-loan-middleman">Middleman (optional)
            <input id="buta-edit-loan-middleman" type="text" maxLength={100} value={editForm.middleman}
              onChange={event => setEditForm(value => ({...value, middleman: event.target.value}))}/>
          </label>
          <label htmlFor="buta-edit-loan-frequency">Interest payment frequency
            <select id="buta-edit-loan-frequency" value={editForm.paymentFrequency}
              onChange={event => setEditForm(value => ({...value, paymentFrequency: event.target.value as PaymentFrequency}))}>
              <option value="monthly">Monthly — once per month</option>
              <option value="semi_monthly">Semi-monthly — 15th and month-end</option>
            </select>
            <small className="buta-lent-schedule-hint">Changing the frequency starts the new schedule today. Existing payment records stay unchanged.</small>
          </label>
          <p className="buta-lent-help">Monthly interest rate: {selected.interestRate}%. Use the existing transaction controls to change outstanding principal; the interest rate and loan date are not edited here.</p>
          {editError && <p role="alert" className="buta-lent-error">{editError}</p>}
          <button type="submit" className="buta-lent-save" disabled={pending}>{pending ? "Saving…" : "Save loan changes"}</button>
        </form>
      </section>
    </div>}

    {showNew&&<div className="buta-lent-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)setShowNew(false);}}>
      <section role="dialog" aria-modal="true" aria-labelledby="buta-add-loan-title" className="buta-lent-new-modal">
        <div className="buta-lent-drawer-head"><div><small>{staging ? "NEW LOAN" : "DEMO ENTRY · NOT SAVED"}</small><h2 id="buta-add-loan-title">{staging ? "New loan" : "New sample loan"}</h2></div><button type="button" aria-label="Close new loan" onClick={()=>setShowNew(false)}><Icon name="close"/></button></div>
        <form onInvalidCapture={() => setNewValidated(true)} onSubmit={addLoan} className="buta-lent-new-form">
          <p>{staging ? "Save a new loan to your account. Existing loans will not be overwritten." : "Create a temporary loan to test the layout. It disappears when you refresh the page."}</p>
          <label>Borrower or loan name<input autoFocus type="text" required maxLength={80} value={newForm.name} aria-invalid={Boolean(loanNameError)} aria-describedby={loanNameError ? "loan-name-error" : undefined} onChange={e=>setNewForm(s=>({...s,name:e.target.value}))} placeholder="e.g., Demo borrower"/><FieldError id="loan-name-error" message={loanNameError} /></label>
          <label>Loan type<select value={newForm.type} onChange={e=>setNewForm(s=>({...s,type:e.target.value as LoanKind}))}><option value="to_others">To others</option><option value="to_self">To self</option></select></label>
          <label>Principal (PHP)<input type="number" required min="0.01" step="0.01" value={newForm.principal} aria-invalid={Boolean(loanAmountError)} aria-describedby={loanAmountError ? "loan-amount-error" : undefined} onChange={e=>setNewForm(s=>({...s,principal:e.target.value}))} placeholder="e.g., 5000"/><FieldError id="loan-amount-error" message={loanAmountError} /></label>
          <label>Monthly interest rate (%)<input type="number" min="0" max="100" step="0.01" value={newForm.interestRate} aria-invalid={Boolean(loanRateError)} aria-describedby={loanRateError ? "loan-rate-error" : undefined} onChange={e=>setNewForm(s=>({...s,interestRate:e.target.value}))}/><FieldError id="loan-rate-error" message={loanRateError} /></label>
          <label>Interest payment frequency<select value={newForm.paymentFrequency} onChange={e=>setNewForm(s=>({...s,paymentFrequency:e.target.value as PaymentFrequency}))}><option value="monthly">Monthly — one payment</option><option value="semi_monthly">Semi-monthly — 15th and month-end</option></select><small className="buta-lent-schedule-hint">The interest rate remains monthly. Semi-monthly uses two half-monthly installments (rounded to centavos); principal is tracked separately.</small></label>
          <label>Middleman (optional)<input type="text" maxLength={80} value={newForm.middleman} onChange={e=>setNewForm(s=>({...s,middleman:e.target.value}))} placeholder="Optional intermediary"/></label>
          <label>Loan date<input type="date" required value={newForm.issued} aria-invalid={Boolean(loanDateError)} aria-describedby={loanDateError ? "loan-date-error" : undefined} onChange={e=>setNewForm(s=>({...s,issued:e.target.value}))}/><FieldError id="loan-date-error" message={loanDateError} /></label>
          <label className="buta-lent-checkbox"><input type="checkbox" checked={newForm.fromBalance} onChange={e=>setNewForm(s=>({...s,fromBalance:e.target.checked}))}/><span><strong>From Balance</strong><small>Link this loan to a Funds expense. Payments, advances, and status changes update that expense in the demo; bank balances are not debited.</small></span></label>
          {newError&&<p role="alert" className="buta-lent-error">{newError}</p>}
          <button type="submit" className="buta-lent-save" disabled={pending}>{pending ? "Saving…" : staging ? "Save loan" : "Add to demo portfolio"}</button>
        </form>
      </section>
    </div>}
  </div>;
}
