"use client";

import { useEffect, useRef, useState } from "react";
import { usePagination, V3Pagination } from "./V3Pagination";
import InfoTip from "./InfoTip";
import { useV2Dialog } from "./V2DialogProvider";
import { mutationRequestBody, type PendingMutation } from "@/lib/v2-mutation-client";
import BudgetSourceEditor from "./BudgetSourceEditor";
import { applyBudgetActionToDemo, budgetCategoryAmount, type BudgetAction, type BudgetSource } from "@/lib/v2-budget-parity";
import { recurringDefaultAllocationAmount } from "@/lib/v2-semi-monthly-defaults";
import { recurringAllocationCategory, visibleSalaryAllocationCategory } from "@/lib/v2-salary-allocation-categories";
import { EmptyState, FieldError, LoadingSkeleton } from "./V2UiStates";
import { computeSSS, computePhilHealth, computePagIBIG, getWithholdingTax } from "@/lib/gov-contributions";
import { computeEightPercentTax, computeGraduatedTax, computeYearPenalties } from "@/lib/freelancer-tax";
import type { Loan } from "./loan-demo-math";
import "./salary-demo.css";

type Kind = "employed" | "freelance";
type Status = "active" | "archived" | "trashed";
type Category = string; // Existing allocations can be named bills, goals, or contributions.
type Allocation = {
  id: number; category: Category; amount: number; destination: string;
  paymentMethod: "Physical" | "Online"; provider: string; date: string; notes: string; loanId?: number;
};
type RecordItem = {
  id: number; type: Kind; amount: number; month: string; frequency: "monthly" | "bi-monthly";
  period: "first" | "second"; dateReceived: string; notes: string; status: Status;
  sss: number; philhealth: number; pagibig: number; tax: number; allocations: Allocation[];
};

type SalaryGate = "both" | Kind;
type DefaultSection = "bills" | "goals";
type RecurringConfig = {
  freelanceSalaryType: SalaryGate; billsSalaryType: SalaryGate; savingsSalaryType: SalaryGate;
  freelanceSss: number; freelancePhilhealth: number; freelancePagibig: number;
  freelanceTaxType: "8_percent" | "graduated" | "fixed";
  freelanceTaxAmount: number; freelanceTaxDeclaredSalary: number;
  freelancePaymentMethod: "Physical" | "Online";
};
type DefaultItem = {
  id: number; name: string; category: Category; amount: number; salaryType: "all" | Kind;
  section?: DefaultSection; subtype?: string; paymentMethod?: "Physical" | "Online";
  subscribedAt?: string; salaryTypeOverride?: SalaryGate | null;
  splitForSemiMonthly?: boolean;
};
const INITIAL_RECURRING: RecurringConfig = {
  freelanceSalaryType: "both", billsSalaryType: "both", savingsSalaryType: "both",
  freelanceSss: 0, freelancePhilhealth: 0, freelancePagibig: 0,
  freelanceTaxType: "8_percent", freelanceTaxAmount: 0,
  freelanceTaxDeclaredSalary: 0, freelancePaymentMethod: "Physical",
};
const BILL_OPTIONS = ["subscription", "electricity", "water", "gas", "internet", "insurance", "other"] as const;
const GOAL_OPTIONS = ["insurance", "hmo", "emergency", "education", "investment", "other"] as const;
const gateApplies = (gate: SalaryGate, kind: Kind) => gate === "both" || gate === kind;
const typeLabel = (gate: SalaryGate | "all") =>
  gate === "both" || gate === "all" ? "Both salary types" : gate === "employed" ? "PH Employer" : "Freelance";
const blankDefault = (section: DefaultSection): DefaultItem => ({
  id: 0, name: "", category: section === "goals" ? "Savings" : "Others",
  amount: 0, salaryType: "all", section,
  subtype: section === "goals" ? "other" : "subscription",
  paymentMethod: "Physical", subscribedAt: currentDate(), salaryTypeOverride: null,
  splitForSemiMonthly: false,
});
type Source = BudgetSource;
type Snapshot = { records: RecordItem[]; defaults: DefaultItem[]; sources: Source[]; filedYears: number[]; recurring: RecurringConfig };
type SalaryTab = "active" | "archive" | "bin" | "tools";
type SalaryTool = "contributions" | "tax" | "budget";

const STORAGE_KEY = "buta-v2-salary-demo-v1";
const CATEGORY_OPTIONS: Category[] = ["Savings", "Loan", "Internet", "Electricity", "Allowance", "Others"];
const PHP = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });
const peso = (n: number) => PHP.format(n);
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const totalAllocated = (r: RecordItem) => cents(r.allocations.reduce((s, a) => s + a.amount, 0));
const validAmount = (n: number) => Number.isFinite(n) && n > 0 && cents(n) === n;
const currentMonth = () => new Date().toISOString().slice(0, 7);
const currentDate = () => new Date().toISOString().slice(0, 10);
const emptyRecord = (): RecordItem => ({
  id: 0, type: "employed", amount: 0, month: currentMonth(), frequency: "monthly",
  period: "first", dateReceived: currentDate(), notes: "", status: "active",
  sss: 0, philhealth: 0, pagibig: 0, tax: 0, allocations: [],
});
const seed: Snapshot = {
  // Entirely fictional demo data. Saved browser records always take precedence.
  records: [
    { ...emptyRecord(), id: 1, type: "employed", month: "2026-11", amount: 38500, frequency: "bi-monthly",
      period: "first", dateReceived: "2026-11-01", notes: "DEMO payroll · first half",
      allocations: [
        { id: 11, category: "Savings", amount: 5000, destination: "Demo emergency fund", paymentMethod: "Online", provider: "Demo bank", date: "2026-11-01", notes: "Fictional monthly savings" },
        { id: 12, category: "Allowance", amount: 12000, destination: "Cash", paymentMethod: "Physical", provider: "", date: "2026-11-01", notes: "Demo monthly spending pool" },
        { id: 13, category: "Internet", amount: 1800, destination: "Demo internet service", paymentMethod: "Online", provider: "Demo wallet", date: "2026-11-01", notes: "Fictional monthly bill" },
        { id: 14, category: "Electricity", amount: 2200, destination: "Demo utility reserve", paymentMethod: "Physical", provider: "", date: "2026-11-01", notes: "Budget only; no cross-module transaction" },
        { id: 15, category: "Loan", amount: 2500, destination: "Demo personal float", paymentMethod: "Online", provider: "Demo bank", date: "2026-11-01", notes: "Reference only; no loan balance changed", loanId: 3 },
      ],
    },
    { ...emptyRecord(), id: 2, type: "freelance", month: "2026-10", amount: 14000,
      dateReceived: "2026-10-27", notes: "DEMO freelance client payment",
      allocations: [
        { id: 21, category: "Savings", amount: 2500, destination: "Demo savings goal", paymentMethod: "Online", provider: "Demo bank", date: "2026-10-27", notes: "Fictional savings" },
        { id: 22, category: "Allowance", amount: 3500, destination: "Cash", paymentMethod: "Physical", provider: "", date: "2026-10-27", notes: "October sample allowance" },
        { id: 23, category: "Others", amount: 850, destination: "Demo software expense", paymentMethod: "Online", provider: "Demo wallet", date: "2026-10-27", notes: "Fictional tools" },
      ],
    },
    { ...emptyRecord(), id: 3, type: "employed", month: "2026-09", amount: 32000,
      dateReceived: "2026-09-30", status: "archived", notes: "DEMO archived payroll record",
      allocations: [
        { id: 31, category: "Savings", amount: 4000, destination: "Demo savings", paymentMethod: "Physical", provider: "", date: "2026-09-30", notes: "Archived example" },
      ],
    },
    { ...emptyRecord(), id: 4, type: "freelance", month: "2026-08", amount: 7600,
      dateReceived: "2026-08-15", status: "trashed", notes: "DEMO record in Bin" },
  ],
  defaults: [
    { id: 101, name: "Demo monthly internet", category: "Internet", amount: 1800, salaryType: "employed" },
    { id: 102, name: "Demo emergency savings", category: "Savings", amount: 2500, salaryType: "all" },
  ],
  sources: [
    { id: 1, name: "Demo primary income", amount: 38500, savings: 20, bills: 30, allowance: 50, mode: "percent" },
    { id: 2, name: "Demo side income", amount: 18000, savings: 3000, bills: 6000, allowance: 9000, mode: "fixed" },
  ],
  filedYears: [2024],
  recurring: INITIAL_RECURRING,
};
function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const x = value as Partial<Snapshot>;
  return Array.isArray(x.records) && x.records.every((r) =>
    r && typeof r.id === "number" && typeof r.amount === "number" &&
    ["active", "archived", "trashed"].includes(r.status) && Array.isArray(r.allocations)
  ) && Array.isArray(x.defaults) && Array.isArray(x.sources) && Array.isArray(x.filedYears);
}
const nextId = () => Date.now() + Math.floor(Math.random() * 10000);
const cardTitle = (title: string, hint: string) => <h2 className="salary-title">{title}<InfoTip text={hint} label={"About " + title}/></h2>;

export default function SalaryDemo({ addSignal, loans, staging = false }: { addSignal: number; loans: Loan[]; staging?: boolean }) {
  const { confirm: askConfirmation } = useV2Dialog();
  const [data, setData] = useState<Snapshot>(seed);
  const [tab, setTab] = useState<SalaryTab>("active");
  const [tool, setTool] = useState<SalaryTool>("contributions");
  const [form, setForm] = useState<RecordItem | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [allocationOpen, setAllocationOpen] = useState(false);
  const [defaultsOpen, setDefaultsOpen] = useState(false);
  const [defaultSection, setDefaultSection] = useState<"freelance" | DefaultSection>("freelance");
  const [recurringForm, setRecurringForm] = useState<RecurringConfig>(INITIAL_RECURRING);
  const [confirmAction, setConfirmAction] = useState<{ id: number; action: Status | "delete" } | null>(null);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const pendingMutation = useRef<PendingMutation | null>(null);
  const [stagingLoans, setStagingLoans] = useState<Loan[]>([]);
  const availableLoans = staging ? stagingLoans : loans;
  const [loaded, setLoaded] = useState(!staging);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    if (!staging) return;
    const controller = new AbortController();
    async function load() {
      try {
        const [response, loanResponse] = await Promise.all([
          fetch("/api/v2/staging/salary", {
            credentials: "same-origin", cache: "no-store", signal: controller.signal,
          }),
          fetch("/api/v2/staging/money-lent", {
            credentials: "same-origin", cache: "no-store", signal: controller.signal,
          }),
        ]);
        const [result, loanResult] = await Promise.all([response.json(), loanResponse.json()]);
        if (!response.ok) throw new Error(result.error || "Salary could not be loaded.");
        if (!loanResponse.ok) throw new Error(loanResult.error || "Loan options could not be loaded.");
        if (controller.signal.aborted) return;
        setData(result as Snapshot);
        setStagingLoans(loanResult.loans as Loan[]);
        setLoadFailed(false);
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadFailed(true);
        setMessage(error instanceof Error ? error.message : "Could not load Salary.");
      } finally {
        if (!controller.signal.aborted) setLoaded(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [staging]);

  async function saveStaging(action: object): Promise<boolean> {
    if (pending) return false;
    setPending(true);
    setMessage("");
    setSuccess("");
    try {
      const response = await fetch("/api/v2/staging/salary", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: mutationRequestBody(action, pendingMutation),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Salary save failed.");
      pendingMutation.current = null;
      setData(result as Snapshot);
      if ("allocation" in action) {
        // The repayment can affect the linked loan's outstanding balance.
        const loanResponse = await fetch("/api/v2/staging/money-lent", {
          credentials: "same-origin", cache: "no-store",
        });
        if (loanResponse.ok) {
          const loanData = await loanResponse.json();
          setStagingLoans(loanData.loans as Loan[]);
        }
      }
      setSuccess("Saved to your account.");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Save failed. Reload before retrying.");
      return false;
    } finally {
      setPending(false);
    }
  }
  const [validateRecord, setValidateRecord] = useState(false);
  const [validateAllocation, setValidateAllocation] = useState(false);
  const [validateDefault, setValidateDefault] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<"All" | Category>("All");
  const [typeFilter, setTypeFilter] = useState<"all" | Kind>("all");
  const [newAllocation, setNewAllocation] = useState({
    category: "Savings" as Category, amount: 0, destination: "", paymentMethod: "Physical" as "Physical" | "Online",
    provider: "BPI", date: currentDate(), notes: "", loanId: "",
  });
  const [defaultForm, setDefaultForm] = useState<DefaultItem>(blankDefault("bills"));

  useEffect(() => {
    if (staging) return;
    // Browser-only restoration runs after hydration, not during effect setup.
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const value: unknown = JSON.parse(saved);
          if (isSnapshot(value)) setData({ ...value, recurring: { ...INITIAL_RECURRING, ...value.recurring } });
          else setMessage("Saved salary demo data could not be read. Displaying sample records.");
        }
      } catch {
        setMessage("Unable to restore this browser's salary demo data.");
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [staging]);
  useEffect(() => {
    if (addSignal === 0) return;
    const timer = window.setTimeout(() => { setTab("active"); openNewRecord(); }, 0);
    return () => window.clearTimeout(timer);
  }, [addSignal]);

  function commit(next: Snapshot): boolean {
    try {
      const json = JSON.stringify(next);
      localStorage.setItem(STORAGE_KEY, json);
      if (localStorage.getItem(STORAGE_KEY) !== json) throw new Error("Write verification failed");
      setData(next);
      setMessage("");
      setSuccess("Saved in this browser preview. No production database was updated.");
      return true;
    } catch {
      setSuccess("");
      setMessage("Could not save this change in your browser. Please enable site storage and retry.");
      return false;
    }
  }
  function loadMissingDemoRecords() {
    // Never replace an existing browser record: only add fixtures with absent IDs.
    const records = seed.records.filter((item) => !data.records.some((saved) => saved.id === item.id));
    const defaults = seed.defaults.filter((item) => !data.defaults.some((saved) => saved.id === item.id));
    const sources = seed.sources.filter((item) => !data.sources.some((saved) => saved.id === item.id));
    const newYears = seed.filedYears.filter((year) => !data.filedYears.includes(year));
    const added = records.length + defaults.length + sources.length + newYears.length;
    if (added === 0) {
      setMessage("All fictional Salary examples are present. Existing browser records were not changed.");
      return;
    }
    if (commit({
      ...data, records: [...data.records, ...records],
      defaults: [...data.defaults, ...defaults],
      sources: [...data.sources, ...sources],
      filedYears: [...data.filedYears, ...newYears],
    })) {
      setMessage(added + " missing fictional Salary examples added. Your existing records were preserved.");
    }
  }

  async function saveRecord(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidateRecord(true);
    if (!form) return;
    if (!validAmount(form.amount) || !/^\d{4}-\d{2}$/.test(form.month)) {
      setMessage("Enter a valid positive amount and salary month."); return;
    }
    const deductions = [form.sss, form.philhealth, form.pagibig, form.tax];
    if (deductions.some((n) => !Number.isFinite(n) || n < 0 || cents(n) !== n)) {
      setMessage("Deductions must be valid amounts with up to two decimal places."); return;
    }
    const isNew = form.id === 0;
    const allocations = isNew ? makeDefaultAllocations(form) : form.allocations;
    if (allocations.reduce((s, a) => s + a.amount, 0) > form.amount) {
      setMessage("Allocations exceed this salary amount. Adjust them before saving."); return;
    }
    const item = { ...form, id: isNew ? nextId() : form.id, allocations };
    if (staging) {
      if (await saveStaging({ action: "record", record: { ...item, id: form.id } })) {
        setForm(null);
        setValidateRecord(false);
      }
    } else if (commit({ ...data, records: isNew ? [item, ...data.records] : data.records.map((r) => r.id === form.id ? item : r) })) setForm(null);
  }
  function makeDefaultAllocations(r: RecordItem) {
    const config = data.recurring;
    let remaining = r.amount;
    const result: Allocation[] = [];
    const items: { category: string; amount: number; destination: string;
      paymentMethod: "Physical" | "Online"; notes: string }[] = [];
    if (gateApplies(config.freelanceSalaryType, r.type)) {
      for (const [category, amount] of [
        ["SSS", config.freelanceSss], ["PhilHealth", config.freelancePhilhealth],
        ["Pag-IBIG", config.freelancePagibig],
        ["TAX", config.freelanceTaxType === "8_percent" ?
          cents(config.freelanceTaxDeclaredSalary * 0.08) : config.freelanceTaxAmount],
      ] as [string, number][]) {
        if (validAmount(amount)) items.push({
          category: "Others", amount, destination: category, paymentMethod: config.freelancePaymentMethod,
          notes: "Freelance Defaults" });
      }
    }
    for (const rule of data.defaults) {
      const section = rule.section ?? (rule.category === "Savings" ? "goals" : "bills");
      const gate = rule.salaryTypeOverride ?? (section === "goals" ?
        config.savingsSalaryType : config.billsSalaryType);
      if (!gateApplies(gate, r.type)) continue;
      items.push({ category: recurringAllocationCategory(section,
        rule.subtype ?? rule.category),
        amount: recurringDefaultAllocationAmount(rule.amount, rule.splitForSemiMonthly, {
          salaryType: r.type, frequency: r.frequency, period: r.period,
        }), destination: rule.name,
        paymentMethod: rule.paymentMethod ?? "Physical",
        notes: section === "goals" ? "Savings Goal" : "Bills & Subscriptions" });
    }
    for (const item of items) {
      if (!validAmount(item.amount) || item.amount > remaining + 0.001) continue;
      result.push({ id: nextId() + result.length, category: item.category, amount: item.amount,
        destination: item.destination, paymentMethod: item.paymentMethod, provider: "",
        date: r.dateReceived || currentDate(), notes: item.notes });
      remaining = cents(remaining - item.amount);
    }
    return result;
  }
  const record = data.records.find((r) => r.id === selected) ?? null;
  // Show older name-based recurring allocations in the right category without
  // rewriting any stored salary amounts or deleting existing test entries.
  const visibleAllocations = record?.allocations.map((allocation) => ({
    ...allocation,
    category: visibleSalaryAllocationCategory(allocation, data.defaults),
    destination: allocation.destination ||
      (allocation.notes === "Freelance Defaults" ? allocation.category : ""),
  })) ?? [];
  const filteredAllocations = visibleAllocations.filter((allocation) =>
    categoryFilter === "All" || allocation.category === categoryFilter);
  const allocPage = usePagination(filteredAllocations, 5);
  const active = data.records.filter((r) => r.status === "active" && (typeFilter === "all" || r.type === typeFilter));
  const salaryPage = usePagination(active, 5);
  const received = active.reduce((s, r) => s + r.amount, 0);
  const allocated = active.reduce((s, r) => s + totalAllocated(r), 0);

  async function moveRecord() {
    if (!confirmAction) return;
    const { id, action } = confirmAction;
    const records = action === "delete" ? data.records.filter((r) => r.id !== id)
      : data.records.map((r) => r.id === id ? { ...r, status: action } : r);
    if (staging) {
      if (await saveStaging(action === "delete"
        ? { action: "record-delete", recordId: id }
        : { action: "record-status", recordId: id, status: action })) {
        setConfirmAction(null); setSelected(null);
      }
    } else if (commit({ ...data, records })) {
      setConfirmAction(null); setSelected(null);
    }
  }
  async function addAllocation(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidateAllocation(true);
    if (!record) return;
    const remaining = cents(record.amount - totalAllocated(record));
    const amount = newAllocation.category === "Allowance" ? remaining : Number(newAllocation.amount);
    if (!validAmount(amount) || amount > remaining) {
      setMessage("Allocation must be greater than zero and cannot exceed the unallocated salary."); return;
    }
    if (!newAllocation.notes.trim()) { setMessage("Add a short note explaining this allocation."); return; }
    if (newAllocation.category === "Loan" && newAllocation.loanId) {
      const loan = availableLoans.find((l) => l.id === Number(newAllocation.loanId));
      if (!loan || loan.type !== "to_self" || loan.status !== "active" || amount > loan.balance) {
        setMessage("Choose an active own-loan whose outstanding principal covers the allocation."); return;
      }
    }
    const allocation: Allocation = {
      id: nextId(), category: newAllocation.category, amount, destination: newAllocation.category === "Allowance" ? "Cash" : newAllocation.destination,
      paymentMethod: newAllocation.paymentMethod, provider: newAllocation.paymentMethod === "Online" ? newAllocation.provider : "",
      date: newAllocation.date || currentDate(), notes: newAllocation.notes.trim(),
      loanId: newAllocation.category === "Loan" && newAllocation.loanId ? Number(newAllocation.loanId) : undefined,
    };
    const records = data.records.map((r) => r.id === record.id ? { ...r, allocations: [...r.allocations, allocation] } : r);
    const saved = staging
      ? await saveStaging({ action: "allocation", recordId: record.id, allocation })
      : commit({ ...data, records });
    if (saved) {
      setAllocationOpen(false);
      setValidateAllocation(false);
      setNewAllocation({ category: "Savings", amount: 0, destination: "", paymentMethod: "Physical", provider: "BPI", date: currentDate(), notes: "", loanId: "" });
    }
  }
  async function removeAllocation(id: number) {
    if (!record || !await askConfirmation(staging
      ? "Permanently remove this Salary allocation? A linked loan deduction will be reversed."
      : "Remove this salary allocation? This cannot be undone in the demo.")) return;
    if (staging) {
      await saveStaging({ action: "allocation-delete", allocationId: id });
    } else {
      commit({ ...data, records: data.records.map((r) =>
        r.id === record.id ? { ...r, allocations: r.allocations.filter((a) => a.id !== id) } : r) });
    }
  }
  async function addDefault(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setValidateDefault(true);
    if (!defaultForm.name.trim() || !validAmount(defaultForm.amount)) {
      setMessage("Enter a default name and positive amount."); return;
    }
    const section = defaultForm.section ?? (defaultForm.category === "Savings" ? "goals" : "bills");
    const subtype = defaultForm.subtype ?? "other";
    if (!(section === "goals" ? GOAL_OPTIONS : BILL_OPTIONS).some(v => v === subtype)) {
      setMessage("Choose a valid recurring category."); return;
    }
    const item = { ...defaultForm, section, subtype };
    const saved = staging
      ? await saveStaging(defaultForm.id === 0
        ? { action: "default-create", value: item }
        : { action: "default-update", id: item.id, value: item })
      : commit({ ...data, defaults: defaultForm.id === 0
        ? [...data.defaults, { ...item, id: nextId(), name: item.name.trim() }]
        : data.defaults.map((d) => d.id === item.id ? item : d) });
    if (saved) {
      setDefaultForm(blankDefault(section));
      setValidateDefault(false);
    }
  }
  async function saveRecurring(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const amounts = [
      recurringForm.freelanceSss, recurringForm.freelancePhilhealth,
      recurringForm.freelancePagibig, recurringForm.freelanceTaxAmount,
      recurringForm.freelanceTaxDeclaredSalary,
    ];
    if (amounts.some((value) => !Number.isFinite(value) || value < 0 || cents(value) !== value)) {
      setMessage("Recurring contributions and tax amounts must have up to two decimal places.");
      return;
    }
    if (staging) await saveStaging({ action: "recurring-update", value: recurringForm });
    else commit({ ...data, recurring: recurringForm });
  }
  function switchDefaultSection(section: "freelance" | DefaultSection) {
    setDefaultSection(section);
    setDefaultForm(blankDefault(section === "freelance" ? "bills" : section));
    setValidateDefault(false);
  }
  async function removeDefault(id: number) {
    if (!await askConfirmation("Remove this recurring allocation default? Existing salary allocations will not change.")) return;
    if (staging) await saveStaging({ action: "default-delete", id });
    else commit({ ...data, defaults: data.defaults.filter((d) => d.id !== id) });
  }

  async function saveToolsChange(change: Partial<Snapshot>): Promise<boolean> {
    if (!staging) return commit({ ...data, ...change });
    if (change.filedYears) {
      const added = change.filedYears.find((y) => !data.filedYears.includes(y));
      const removed = data.filedYears.find((y) => !change.filedYears!.includes(y));
      if (added !== undefined) return saveStaging({ action: "filing-year", year: added, filed: true });
      if (removed !== undefined) return saveStaging({ action: "filing-year", year: removed, filed: false });
      return true;
    }
    if (change.sources) {
      const created = change.sources.find((source) =>
        !data.sources.some((existing) => existing.id === source.id));
      const deleted = data.sources.find((source) =>
        !change.sources!.some((existing) => existing.id === source.id));
      if (created) return saveStaging({ action: "budget-create", source: created });
      if (deleted) return saveStaging({ action: "budget-delete", sourceId: deleted.id });
    }
    return false;
  }

  async function saveBudgetAction(action: BudgetAction): Promise<boolean> {
    if (staging) return saveStaging(action);
    return commit({ ...data, sources: applyBudgetActionToDemo(data.sources, action, nextId()) });
  }

  function openNewRecord() {
    setValidateRecord(false);
    setForm(emptyRecord());
  }
  const recordIssue = (invalid: boolean, message: string) => validateRecord && invalid ? message : undefined;
  const allocationIssue = (invalid: boolean, message: string) => validateAllocation && invalid ? message : undefined;
  const defaultIssue = (invalid: boolean, message: string) => validateDefault && invalid ? message : undefined;
  const salaryAmountError = form ? recordIssue(!validAmount(form.amount), "Enter an amount greater than zero.") : undefined;
  const salaryMonthError = form ? recordIssue(!/^\d{4}-\d{2}$/.test(form.month), "Choose a salary month.") : undefined;
  const allocationRemaining = record ? cents(record.amount - totalAllocated(record)) : 0;
  const allocationAmount = newAllocation.category === "Allowance" ? allocationRemaining : Number(newAllocation.amount);
  const allocationAmountError = allocationIssue(!validAmount(allocationAmount) || allocationAmount > allocationRemaining, "Enter a positive amount no greater than the unallocated balance.");
  const allocationNotesError = allocationIssue(!newAllocation.notes.trim(), "Explain the purpose of this allocation.");
  const defaultNameError = defaultIssue(!defaultForm.name.trim(), "Enter a recurring-default name.");
  const defaultAmountError = defaultIssue(!validAmount(defaultForm.amount), "Enter a positive monthly amount.");

  if (staging && !loaded) return <LoadingSkeleton label="Loading Salary records" />;
  if (staging && loadFailed) return <EmptyState title="Could not load Salary" description={message || "Check your connection or sign in again, then reload."} />;

  return (
    <div className="salary-demo">
      {message && <div className="salary-notice" role="alert">{message}<button type="button" onClick={() => setMessage("")}>Dismiss</button></div>}
      {success && <div className="salary-notice" role="status">{success}<button type="button" onClick={() => setSuccess("")}>Dismiss</button></div>}
      <div className="salary-bar">
        <div className="salary-tabs" role="tablist" aria-label="Salary sections">
          {([["active", "Active"], ["bin", "Bin"], ["tools", "Tools"]] as Array<readonly [SalaryTab, string]>).map(([id, title]) =>
            <button type="button" key={id} role="tab" aria-selected={tab === id} className={tab === id ? "selected" : ""} onClick={() => { setTab(id); setSelected(null); }}>{title}{id === "bin" ? " (" + data.records.filter((r) => r.status === "trashed" || r.status === "archived").length + ")" : ""}</button>)}
        </div>
        {tab === "active" && <div className="salary-bar-actions">{!staging && <button type="button" className="salary-secondary" onClick={loadMissingDemoRecords}>Load missing demo data</button>}<button type="button" className="salary-secondary" onClick={() => { setRecurringForm(data.recurring); setDefaultsOpen(true); }}>Recurring defaults</button><button type="button" className="salary-primary" onClick={() => openNewRecord()}>+ Add record</button></div>}
      </div>

      {tab === "active" && <>
        <div className="salary-stats">
          <div className="salary-panel">{cardTitle("Salary records", "View all active payroll and freelance income records for the selected type.")}<strong>{active.length}</strong></div>
          <div className="salary-panel">{cardTitle("Total received", "The combined amount entered for these active salary records.")}<strong>{peso(received)}</strong></div>
          <div className="salary-panel">{cardTitle("Allocated", "Money assigned to savings, bills, loans, allowance, and other planned expenses.")}<strong>{peso(allocated)}</strong><small>Unallocated: {peso(received - allocated)}</small></div>
        </div>
        <section className="salary-panel">
          <div className="salary-section-heading">{cardTitle("Income records", "Open a record to view allocations, add notes, edit details, or move it to Archive or Bin.")}<label>Show <select aria-label="Filter income type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as "all" | Kind)}><option value="all">All income</option><option value="employed">PH Employer</option><option value="freelance">Freelance</option></select></label></div>
          <div className="salary-records">
            {active.length === 0 && <EmptyState title={typeFilter === "all" ? "No active salary records" : "No income records match this filter"} description={typeFilter === "all" ? "Add a salary or freelance income record to start allocating income." : "The current income-type filter has no matching records."} action={typeFilter === "all" ? { label: "Add income record", onClick: () => openNewRecord() } : { label: "Show all income types", onClick: () => setTypeFilter("all") }} />}
            {salaryPage.pageItems.map((r) => <button type="button" className="salary-record" key={r.id} onClick={() => { setSelected(r.id); setAllocationOpen(false); }}>
              <span><strong>{peso(r.amount)}</strong><small>{r.type === "employed" ? "PH Employer" : "Freelance"} · {r.month} · {r.frequency === "bi-monthly" ? (r.period === "first" ? "1st Half" : "2nd Half") : "Monthly"}</small><small>{r.notes || "No notes"}</small></span>
              <span className="salary-record-right"><b>{peso(cents(r.amount - totalAllocated(r)))}</b><small>Available · {r.allocations.length} allocations</small></span>
            </button>)}
          </div>
          <V3Pagination
            page={salaryPage.page}
            totalPages={salaryPage.totalPages}
            pageSize={salaryPage.pageSize}
            totalItems={salaryPage.totalItems}
            onPageChange={salaryPage.setPage}
            onPageSizeChange={salaryPage.setPageSize}
          />
        </section>
      </>}

      {(tab === "archive" || tab === "bin") && <section className="salary-panel">
        {cardTitle("Salary bin", "Restore an accidentally removed record, or delete it permanently after confirmation.")}
        <div className="salary-records">
          {data.records.filter((r) => r.status === "trashed" || r.status === "archived").map((r) => <div className="salary-record salary-record-static" key={r.id}>
            <span><strong>{peso(r.amount)}</strong><small>{r.type === "employed" ? "PH Employer" : "Freelance"} · {r.month}</small><small>{r.notes}</small></span>
            <span className="salary-row-actions"><button type="button" onClick={() => setConfirmAction({ id: r.id, action: "active" })}>Restore</button><button type="button" className="salary-danger" onClick={() => setConfirmAction({ id: r.id, action: "delete" })}>Delete forever</button></span>
          </div>)}
          {!data.records.some((r) => r.status === "trashed" || r.status === "archived") && <EmptyState title="No deleted salary records" description="Records moved to Bin will appear here. Your active income records are unchanged." />}
        </div>
      </section>}

      {tab === "tools" && <SalaryTools tool={tool} setTool={setTool} sources={data.sources} filedYears={data.filedYears} onChange={saveToolsChange} onBudgetAction={saveBudgetAction}/>}

      {selected !== null && record && <div className="salary-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) { setSelected(null); setAllocationOpen(false); } }}>
        <section role="dialog" aria-modal="true" aria-labelledby="salary-detail-heading" className="salary-dialog salary-detail-dialog">
          <div className="salary-dialog-actions salary-record-actions" role="group" aria-label="Salary record actions">
            <button type="button" aria-controls="salary-allocation-form" aria-expanded={allocationOpen} onClick={() => { setValidateAllocation(false); setAllocationOpen((open) => !open); }}>{allocationOpen ? "Hide allocation" : "+ Add allocation"}</button>
            <button type="button" onClick={() => { setValidateRecord(false); setForm({ ...record }); setSelected(null); }}>Edit record</button>
            <button type="button" className="salary-danger" onClick={() => setConfirmAction({ id: record.id, action: "trashed" })}>Move to Bin</button>
          </div>
          <div className="salary-dialog-head"><div><h2 id="salary-detail-heading">{record.type === "employed" ? "PH Employer" : "Freelance"} · {peso(record.amount)}</h2><p>{record.month} · {record.frequency === "bi-monthly" ? (record.period === "first" ? "1st Half" : "2nd Half") : "Monthly"}</p></div><button type="button" aria-label="Close salary record" onClick={() => { setSelected(null); setAllocationOpen(false); }}>×</button></div>
          <div className="salary-detail-sections">
            <div className="salary-detail-panel">
              <div className="salary-breakdown"><span>Allocated {peso(totalAllocated(record))}</span><strong>Remaining {peso(cents(record.amount - totalAllocated(record)))}</strong></div>
              <p className="salary-note">{record.notes || "No notes added"} · Received {record.dateReceived || "not specified"}</p>
            </div>
            <div className="salary-detail-panel">
              {allocationOpen && <form id="salary-allocation-form" className="salary-form salary-allocation-form" onInvalidCapture={() => setValidateAllocation(true)} onSubmit={addAllocation}>
                <h3>Add allocation</h3>
                <div className="salary-form-grid">
                  <label>Category <select value={newAllocation.category} onChange={(e) => setNewAllocation({ ...newAllocation, category: e.target.value as Category })}>{CATEGORY_OPTIONS.map((c) => <option key={c}>{c}</option>)}</select></label>
                  <label>Amount <input type="number" step="0.01" min="0.01" max={cents(record.amount - totalAllocated(record))} required disabled={newAllocation.category === "Allowance"} value={newAllocation.category === "Allowance" ? cents(record.amount - totalAllocated(record)) : newAllocation.amount || ""} aria-invalid={Boolean(allocationAmountError)} aria-describedby={allocationAmountError ? "salary-allocation-amount-error" : undefined} onChange={(e) => setNewAllocation({ ...newAllocation, amount: Number(e.target.value) })}/><FieldError id="salary-allocation-amount-error" message={allocationAmountError} /></label>
                  <label>Destination <input value={newAllocation.category === "Allowance" ? "Cash" : newAllocation.destination} disabled={newAllocation.category === "Allowance"} onChange={(e) => setNewAllocation({ ...newAllocation, destination: e.target.value })} placeholder="Where will this money go?"/></label>
                  <label>Sent via <select value={newAllocation.paymentMethod} onChange={(e) => setNewAllocation({ ...newAllocation, paymentMethod: e.target.value as "Physical" | "Online" })}><option>Physical</option><option>Online</option></select></label>
                  {newAllocation.paymentMethod === "Online" && <label>Provider <input value={newAllocation.provider} onChange={(e) => setNewAllocation({ ...newAllocation, provider: e.target.value })} placeholder="BPI, GCash, etc." required/></label>}
                  <label>Date <input type="date" value={newAllocation.date} onChange={(e) => setNewAllocation({ ...newAllocation, date: e.target.value })}/></label>
                  {newAllocation.category === "Loan" && <label>{staging ? "Deduct from own loan" : "Own loan"} <select value={newAllocation.loanId} onChange={(e) => setNewAllocation({ ...newAllocation, loanId: e.target.value })}><option value="">No linked loan</option>{availableLoans.filter((l) => l.type === "to_self" && l.status === "active").map((l) => <option key={l.id} value={l.id}>{l.name} · {peso(l.balance)} outstanding</option>)}</select></label>}
                </div>
                <label>Notes <InfoTip text="Write why you set this money aside so you can recognize the allocation later."/><textarea required value={newAllocation.notes} aria-invalid={Boolean(allocationNotesError)} aria-describedby={allocationNotesError ? "salary-allocation-notes-error" : undefined} onChange={(e) => setNewAllocation({ ...newAllocation, notes: e.target.value })}/><FieldError id="salary-allocation-notes-error" message={allocationNotesError} /></label>
                {newAllocation.category === "Allowance" && <p className="salary-hint">Allowance uses the remaining unallocated amount, as in the original app.</p>}
                {newAllocation.category === "Loan" && <p className="salary-hint">{staging ? "Selecting an own loan records a principal repayment and updates Money Lent and Funds atomically. Leaving it unselected creates an ordinary allocation." : "Loan selection is a demo reference only. It does not reduce a Money Lent balance in the browser preview."}</p>}
                <div className="salary-dialog-actions"><button type="button" className="salary-secondary" onClick={() => setAllocationOpen(false)}>Cancel</button><button type="submit" className="salary-primary" disabled={pending}>{pending ? "Saving…" : "Save allocation"}</button></div>
              </form>}
              {cardTitle("Salary allocations", "Assign this salary to a category. Your remaining amount decreases as you add allocations; tap an entry for its details.")}
              <div className="salary-filters">{(["All", ...CATEGORY_OPTIONS] as const).map((item) => <button type="button" key={item} aria-pressed={categoryFilter === item} className={categoryFilter === item ? "selected" : ""} onClick={() => setCategoryFilter(item)}>{item}</button>)}</div>
              <div className="salary-allocation-list">
                {allocPage.pageItems.map((a) =>
                  <div key={a.id} className="salary-allocation"><div><strong>{a.category}: {peso(a.amount)}</strong><small>{a.destination} · {a.paymentMethod}{a.paymentMethod === "Online" ? " (" + a.provider + ")" : ""}</small><small>{a.date} · {a.notes}</small>{a.loanId && <small>Linked own loan #{a.loanId} {staging ? "(principal repayment)" : "(demo reference only)"}</small>}</div><button type="button" disabled={pending} aria-label={"Remove " + a.category + " allocation"} onClick={() => void removeAllocation(a.id)}>Remove</button></div>)}
                {filteredAllocations.length === 0 && <p className="salary-empty">No allocations for this selection.</p>}
              </div>
              <V3Pagination
                page={allocPage.page}
                totalPages={allocPage.totalPages}
                pageSize={allocPage.pageSize}
                totalItems={allocPage.totalItems}
                onPageChange={allocPage.setPage}
                onPageSizeChange={allocPage.setPageSize}
              />
            </div>
          </div>
        </section>
      </div>}

      {form && <div className="salary-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setForm(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="salary-form-heading" className="salary-dialog">
          <div className="salary-dialog-head"><h2 id="salary-form-heading">{form.id ? "Edit salary record" : "Add salary record"}</h2><button type="button" aria-label="Close record form" onClick={() => setForm(null)}>×</button></div>
          <form className="salary-form" onInvalidCapture={() => setValidateRecord(true)} onSubmit={saveRecord}>
            <fieldset><legend>Income type <InfoTip text="Choose PH Employer for payroll income with optional deductions, or Freelance for independent work payments."/></legend><div className="salary-radio-row">{([["employed", "PH Employer"], ["freelance", "Freelance"]] as const).map(([value, label]) => <label key={value}><input type="radio" checked={form.type === value} onChange={() => setForm({ ...form, type: value })}/>{label}</label>)}</div></fieldset>
            <div className="salary-form-grid"><label>Amount <input required type="number" min="0.01" step="0.01" value={form.amount || ""} aria-invalid={Boolean(salaryAmountError)} aria-describedby={salaryAmountError ? "salary-record-amount-error" : undefined} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}/><FieldError id="salary-record-amount-error" message={salaryAmountError} /></label>
              <label>Salary month <input required type="month" value={form.month} aria-invalid={Boolean(salaryMonthError)} aria-describedby={salaryMonthError ? "salary-record-month-error" : undefined} onChange={(e) => setForm({ ...form, month: e.target.value })}/><FieldError id="salary-record-month-error" message={salaryMonthError} /></label>
              <label>Pay frequency <select value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value as "monthly" | "bi-monthly" })}><option value="monthly">Monthly</option><option value="bi-monthly">Semi-monthly</option></select></label>
              {form.type === "employed" && form.frequency === "bi-monthly" && <label>Pay period <select value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value as "first" | "second" })}><option value="first">1st Half</option><option value="second">2nd Half</option></select></label>}
              <label>Date received <input type="date" value={form.dateReceived} onChange={(e) => setForm({ ...form, dateReceived: e.target.value })}/></label>
            </div>
            {form.type === "employed" && <fieldset><legend>Optional payslip deductions <InfoTip text="Enter the deduction amounts shown on your payslip. These are saved alongside your income for reference."/></legend><div className="salary-form-grid">{([["sss", "SSS"], ["philhealth", "PhilHealth"], ["pagibig", "Pag-IBIG"], ["tax", "Withholding Tax"]] as const).map(([key, label]) => <label key={key}>{label}<input type="number" min="0" step="0.01" value={form[key] || ""} aria-invalid={Boolean(recordIssue(!Number.isFinite(form[key]) || form[key] < 0 || cents(form[key]) !== form[key], "Enter a nonnegative amount with up to two decimals."))} onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })}/><FieldError id={"salary-deduction-error-" + key} message={recordIssue(!Number.isFinite(form[key]) || form[key] < 0 || cents(form[key]) !== form[key], "Enter a nonnegative amount with up to two decimals.")} /></label>)}</div></fieldset>}
            <label>Notes <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></label>
            {form && validateRecord && form.allocations.reduce((sum, a) => sum + a.amount, 0) > form.amount && <p className="buta-field-error" role="alert">Existing allocations exceed this salary. Increase the salary or adjust allocations before saving.</p>}
             <p className="salary-hint">{staging ? "This record and its optional payslip deductions will be saved to your account. Defaults are applied in order when new records are created; any larger than the remaining salary are skipped." : "Recurring defaults matching this income type are applied when you save a new record. All figures are fictional and kept in this browser."}</p>
            <div className="salary-dialog-actions"><button type="button" className="salary-secondary" onClick={() => setForm(null)}>Cancel</button><button className="salary-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save record"}</button></div>
          </form>
        </section>
      </div>}

      {defaultsOpen && <div className="salary-backdrop" onMouseDown={(e) => {
        if (e.target === e.currentTarget) setDefaultsOpen(false);
      }}>
        <section role="dialog" aria-modal="true" aria-labelledby="salary-defaults-heading" className="salary-dialog">
          <div className="salary-dialog-head">
            <div><h2 id="salary-defaults-heading">Recurring defaults</h2>
              <p>Choose a type to edit automatic allocations for future salary records.</p>
            </div>
            <button type="button" aria-label="Close recurring defaults" onClick={() => setDefaultsOpen(false)}>×</button>
          </div>
          <div className="salary-tabs salary-tool-tabs" role="tablist" aria-label="Recurring default types">
            {([["freelance", "Freelance"], ["bills", "Bills"], ["goals", "Savings Goals"]] as const).map(([section, label]) =>
              <button type="button" role="tab" key={section} aria-selected={defaultSection === section}
                className={defaultSection === section ? "selected" : ""}
                onClick={() => switchDefaultSection(section)}>{label}</button>)}
          </div>

          <form className="salary-form" onSubmit={saveRecurring}>
            {defaultSection === "freelance" ? <>
              <h3>Freelance contributions and tax defaults</h3>
              <label>Apply contributions and tax to
                <select value={recurringForm.freelanceSalaryType} onChange={e => setRecurringForm({ ...recurringForm,
                  freelanceSalaryType: e.target.value as SalaryGate })}>
                  <option value="both">Both salary types</option><option value="employed">PH Employer only</option>
                  <option value="freelance">Freelance only</option>
                </select>
              </label>
              <div className="salary-form-grid">
                {([["freelanceSss", "SSS"], ["freelancePhilhealth", "PhilHealth"],
                  ["freelancePagibig", "Pag-IBIG"]] as const).map(([field, label]) =>
                  <label key={field}>{label} (₱)
                    <input type="number" min="0" step="0.01" value={recurringForm[field]}
                      onChange={e => setRecurringForm({ ...recurringForm, [field]: Number(e.target.value) })}/>
                  </label>)}
              </div>
              <label>Tax type
                <select value={recurringForm.freelanceTaxType} onChange={e => setRecurringForm({ ...recurringForm,
                  freelanceTaxType: e.target.value as RecurringConfig["freelanceTaxType"] })}>
                  <option value="8_percent">8% Optional</option>
                  <option value="graduated">Graduated</option>
                  <option value="fixed">Fixed Amount</option>
                </select>
              </label>
              {recurringForm.freelanceTaxType === "8_percent" ?
                <label>Declared salary (annual, ₱)
                  <input type="number" min="0" step="0.01" value={recurringForm.freelanceTaxDeclaredSalary}
                    onChange={e => setRecurringForm({ ...recurringForm, freelanceTaxDeclaredSalary: Number(e.target.value) })}/>
                </label> :
                <label>Tax amount (₱)
                  <input type="number" min="0" step="0.01" value={recurringForm.freelanceTaxAmount}
                    onChange={e => setRecurringForm({ ...recurringForm, freelanceTaxAmount: Number(e.target.value) })}/>
                </label>}
              <label>Payment method
                <select value={recurringForm.freelancePaymentMethod}
                  onChange={e => setRecurringForm({ ...recurringForm,
                    freelancePaymentMethod: e.target.value as "Physical" | "Online" })}>
                  <option value="Physical">Physical</option><option value="Online">Online</option>
                </select>
              </label>
              <p className="salary-hint">The original app uses 8% of the entered declared salary for the 8% default. Graduated and fixed options use your entered tax amount; this form does not independently calculate income tax.</p>
            </> : <>
              <label>Apply {defaultSection === "bills" ? "bills and subscriptions" : "savings goals"} to
                <select value={defaultSection === "bills" ? recurringForm.billsSalaryType : recurringForm.savingsSalaryType}
                  onChange={e => setRecurringForm({ ...recurringForm, [defaultSection === "bills" ?
                    "billsSalaryType" : "savingsSalaryType"]: e.target.value as SalaryGate })}>
                  <option value="both">Both salary types</option><option value="employed">PH Employer only</option>
                  <option value="freelance">Freelance only</option>
                </select>
              </label>
              <p className="salary-hint">This rule applies unless an individual item has its own salary-type override.</p>
            </>}
            <div className="salary-dialog-actions">
              <button type="submit" className="salary-primary" disabled={pending}>
                {pending ? "Saving…" : "Save section settings"}
              </button>
            </div>
          </form>

          {defaultSection !== "freelance" && <>
            {cardTitle(defaultSection === "bills" ? "Bills and subscriptions" : "Savings goals",
              "Existing records are preserved. Changes affect future salary auto-allocations only.")}
            {data.defaults.filter(d => (d.section ?? (d.category === "Savings" ? "goals" : "bills")) === defaultSection)
              .map(d => <div key={d.id} className="salary-default-row">
                <span><strong>{d.name} · {peso(d.amount)}</strong>
                  <small>{d.subtype ?? d.category} · {d.paymentMethod ?? "Physical"} ·
                    {d.salaryTypeOverride == null ? " Inherits group" : " " + typeLabel(d.salaryTypeOverride)}
                    {d.splitForSemiMonthly ? " · 50/50 PH Employer semi-monthly" : ""}
                  </small>
                </span>
                <div className="salary-row-actions">
                  <button type="button" disabled={pending} onClick={() => {
                    setDefaultForm({ ...d, section: defaultSection,
                      subtype: d.subtype ?? (defaultSection === "goals" ? "other" : "subscription") });
                    setValidateDefault(false);
                  }}>Edit</button>
                  <button type="button" disabled={pending} onClick={() => void removeDefault(d.id)}>Remove</button>
                </div>
              </div>)}
            {!data.defaults.some(d => (d.section ?? (d.category === "Savings" ? "goals" : "bills")) === defaultSection) &&
              <p className="salary-empty">No recurring items in this section.</p>}
            <form className="salary-form" onSubmit={addDefault} onInvalidCapture={() => setValidateDefault(true)}>
              <h3>{defaultForm.id ? "Edit" : "Add"} {defaultSection === "bills" ? "bill" : "savings goal"}</h3>
              <div className="salary-form-grid">
                <label>Name
                  <input required value={defaultForm.name} onChange={e => setDefaultForm({ ...defaultForm, name: e.target.value })}
                    aria-invalid={Boolean(defaultNameError)}/>
                  <FieldError id="salary-default-name-error" message={defaultNameError}/>
                </label>
                <label>Amount (₱)
                  <input required type="number" min="0.01" step="0.01" value={defaultForm.amount || ""}
                    onChange={e => setDefaultForm({ ...defaultForm, amount: Number(e.target.value) })}
                    aria-invalid={Boolean(defaultAmountError)}/>
                  <FieldError id="salary-default-amount-error" message={defaultAmountError}/>
                </label>
                <label>Category
                  <select value={defaultForm.subtype ?? (defaultSection === "goals" ? "other" : "subscription")}
                    onChange={e => setDefaultForm({ ...defaultForm, subtype: e.target.value,
                      category: defaultSection === "goals" ? "Savings" : e.target.value === "internet" ?
                        "Internet" : e.target.value === "electricity" ? "Electricity" : "Others" })}>
                    {(defaultSection === "goals" ? GOAL_OPTIONS : BILL_OPTIONS).map(option =>
                      <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}
                  </select>
                </label>
                <label>Payment method
                  <select value={defaultForm.paymentMethod ?? "Physical"}
                    onChange={e => setDefaultForm({ ...defaultForm,
                      paymentMethod: e.target.value as "Physical" | "Online" })}>
                    <option value="Physical">Physical</option><option value="Online">Online</option>
                  </select>
                </label>
                {defaultSection === "bills" && (defaultForm.subtype ?? "subscription") === "subscription" && <label>Subscribed since
                  <input type="date" value={defaultForm.subscribedAt ?? currentDate()}
                    onChange={e => setDefaultForm({ ...defaultForm, subscribedAt: e.target.value })}/>
                </label>}
                <label>Override salary type for this item
                  <select value={defaultForm.salaryTypeOverride ?? "inherit"}
                    onChange={e => setDefaultForm({ ...defaultForm,
                      salaryTypeOverride: e.target.value === "inherit" ? null : e.target.value as SalaryGate })}>
                    <option value="inherit">Inherit section setting</option>
                    <option value="both">Both salary types</option>
                    <option value="employed">PH Employer only</option>
                    <option value="freelance">Freelance only</option>
                  </select>
                </label>
                {(defaultForm.salaryTypeOverride ??
                  (defaultSection === "bills" ? recurringForm.billsSalaryType : recurringForm.savingsSalaryType)) !== "freelance" && (
                  <label>
                    <input type="checkbox" checked={defaultForm.splitForSemiMonthly === true}
                      onChange={e => setDefaultForm({ ...defaultForm, splitForSemiMonthly: e.target.checked })}/>
                    Split 50/50 for PH Employer semi-monthly pay
                  </label>
                )}
                {defaultForm.splitForSemiMonthly && (
                  <p className="salary-hint">
                    Monthly default remains {peso(defaultForm.amount)}. PH Employer first half:{" "}
                    {peso(recurringDefaultAllocationAmount(defaultForm.amount, true, {
                      salaryType: "employed", frequency: "bi-monthly", period: "first",
                    }))}; second half:{" "}
                    {peso(recurringDefaultAllocationAmount(defaultForm.amount, true, {
                      salaryType: "employed", frequency: "bi-monthly", period: "second",
                    }))}. Monthly payroll and Freelance are unchanged.
                  </p>
                )}
              </div>
              <div className="salary-dialog-actions">
                {defaultForm.id !== 0 && <button type="button" className="salary-secondary"
                  onClick={() => setDefaultForm(blankDefault(defaultSection))}>Cancel edit</button>}
                <button type="submit" className="salary-primary" disabled={pending}>
                  {pending ? "Saving…" : defaultForm.id ? "Save changes" : "Add default"}
                </button>
              </div>
            </form>
          </>}
        </section>
      </div>}

      {confirmAction && <div className="salary-backdrop salary-confirm-backdrop"><section role="alertdialog" aria-modal="true" aria-labelledby="salary-confirm-heading" className="salary-dialog salary-confirm"><h2 id="salary-confirm-heading">Confirm {confirmAction.action === "delete" ? "permanent deletion" : confirmAction.action === "trashed" ? "moving to Bin" : confirmAction.action === "archived" ? "archiving" : "restoring"}?</h2><p>{confirmAction.action === "delete" ? (staging ? "This salary record and its allocations will be permanently deleted from staging." : "This salary record and its allocations will be permanently deleted from this demo browser.") : "This salary record will move to the selected section. You can restore archived or binned records."}</p><div className="salary-dialog-actions"><button type="button" className="salary-secondary" onClick={() => setConfirmAction(null)}>Cancel</button><button type="button" className={confirmAction.action === "delete" ? "salary-danger-solid" : "salary-primary"} onClick={moveRecord}>Confirm</button></div></section></div>}

      <p className="salary-hint salary-disclaimer">{staging ? "Salary records, recurring settings, and Salary Tools are saved securely to your account." : "Salary V2 is a browser-local demonstration. Savings, loan deductions and Allowance still need database-backed cross-module integration before production release."}</p>
    </div>
  );
}

function SalaryTools({ tool, setTool, sources, filedYears, onChange, onBudgetAction }: {
  tool: SalaryTool; setTool: (value: SalaryTool) => void; sources: Source[]; filedYears: number[];
  onChange: (change: Partial<Snapshot>) => boolean | Promise<boolean>;
  onBudgetAction: (action: BudgetAction) => boolean | Promise<boolean>;
}) {
  const { confirm: askConfirmation } = useV2Dialog();
  const [gross, setGross] = useState(25000);
  const [freq, setFreq] = useState<1 | 2>(2);
  const [bonus, setBonus] = useState(0);
  const [nightHours, setNightHours] = useState(0);
  const [hourlyRate, setHourlyRate] = useState(0);
  const [nightPremiumPercent, setNightPremiumPercent] = useState(10);
  const [freelancerSSS, setFreelancerSSS] = useState(0);
  const [freelancerPhilHealth, setFreelancerPhilHealth] = useState(0);
  const [freelancerPagIBIG, setFreelancerPagIBIG] = useState(0);
  const [annualGross, setAnnualGross] = useState(600000);
  const [method, setMethod] = useState<"8_percent" | "graduated">("8_percent");
  const [yearFrom, setYearFrom] = useState(2025);
  const [yearTo, setYearTo] = useState(2026);
  const [addingSource, setAddingSource] = useState(false);
  const [sourceError, setSourceError] = useState("");
  const [draftSource, setDraftSource] = useState<Source>({ id: 0, name: "", amount: 0, savings: 20, bills: 30, allowance: 50 });
  const monthly = gross * freq;
  const sss = computeSSS(monthly), ph = computePhilHealth(monthly), pag = computePagIBIG(monthly);
  const yearlyTaxable = Math.max(0, monthly * 12 - (sss.employeeShare + ph.employeeShare + pag.employeeShare) * 12 - Math.min(90000, bonus));
  const periodTax = getWithholdingTax(yearlyTaxable).tax / (12 * freq);
  const net = gross - (sss.employeeShare + ph.employeeShare + pag.employeeShare) / freq - periodTax;
  const nightPremium = cents(Math.max(0, nightHours) * Math.max(0, hourlyRate) * Math.max(0, nightPremiumPercent) / 100);
  const taxDue = method === "8_percent" ? computeEightPercentTax(annualGross) : computeGraduatedTax(annualGross);
  const monthlyFreelancerContributions = cents(freelancerSSS + freelancerPhilHealth + freelancerPagIBIG);
  const annualFreelancerContributions = cents(monthlyFreelancerContributions * 12);
  const taxYears = Array.from({ length: Math.max(0, Math.min(20, yearTo - yearFrom + 1)) }, (_, i) => yearFrom + i);
  const totalIncome = sources.reduce((s, x) => s + x.amount, 0);
  const customCategoryTotal = cents(sources.reduce((total, source) =>
    total + (source.categories ?? []).filter((category) =>
      !["savings", "bills", "allowance"].includes(category.name.toLowerCase()))
      .reduce((sum, category) => sum + budgetCategoryAmount(source, category), 0), 0));
  const splitAmount = (source: Source, key: "savings" | "bills" | "allowance") =>
    source.mode === "fixed" ? source[key] : cents(source.amount * source[key] / 100);
  const totals = {
    savings: cents(sources.reduce((sum, s) => sum + splitAmount(s, "savings"), 0)),
    bills: cents(sources.reduce((sum, s) => sum + splitAmount(s, "bills"), 0)),
    allowance: cents(sources.reduce((sum, s) => sum + splitAmount(s, "allowance"), 0)),
  };
  const splitTotal = cents(draftSource.savings + draftSource.bills + draftSource.allowance);
  const splitValid = [draftSource.savings, draftSource.bills, draftSource.allowance].every((v) => Number.isFinite(v) && v >= 0)
    && (draftSource.mode === "fixed"
      ? Math.abs(splitTotal - draftSource.amount) < 0.01 && [draftSource.savings, draftSource.bills, draftSource.allowance].every((v) => cents(v) === v)
      : Math.abs(splitTotal - 100) < 0.001 && [draftSource.savings, draftSource.bills, draftSource.allowance].every((v) => v <= 100));
  return <section className="salary-panel">
    <div className="salary-tabs salary-tool-tabs">{([["contributions", "Gov't Contributions"], ["tax", "Freelancer Tax"], ["budget", "Budget Tracker"]] as const).map(([id, title]) => <button type="button" role="tab" aria-selected={tool === id} key={id} className={tool === id ? "selected" : ""} onClick={() => setTool(id)}>{title}</button>)}</div>
    {tool === "contributions" && <>
      {cardTitle("Government contributions", "Estimate payroll deductions and employer contributions using the same calculation rules as the original app. Always check your actual payslip.")}
      <div className="salary-form-grid"><label>Gross pay per period <input type="number" min="0" step="0.01" value={gross} onChange={(e) => setGross(Number(e.target.value) || 0)}/></label><label>Payroll frequency <select value={freq} onChange={(e) => setFreq(Number(e.target.value) as 1 | 2)}><option value={1}>Monthly</option><option value={2}>Semi-monthly</option></select></label><label>Annual non-taxable bonus <input type="number" min="0" step="0.01" value={bonus} onChange={(e) => setBonus(Number(e.target.value) || 0)}/></label><label>Night hours worked <input type="number" min="0" step="0.5" value={nightHours} onChange={(e) => setNightHours(Math.max(0, Number(e.target.value) || 0))}/></label><label>Base hourly rate (₱) <input type="number" min="0" step="0.01" value={hourlyRate} onChange={(e) => setHourlyRate(Math.max(0, Number(e.target.value) || 0))}/></label><label>Night premium (%) <input type="number" min="0" step="0.01" value={nightPremiumPercent} onChange={(e) => setNightPremiumPercent(Math.max(0, Number(e.target.value) || 0))}/></label></div>
      <div className="salary-tool-results">{[["SSS (employee / employer)", peso(sss.employeeShare / freq) + " / " + peso(sss.employerShare / freq)], ["PhilHealth (employee / employer)", peso(ph.employeeShare / freq) + " / " + peso(ph.employerShare / freq)], ["Pag-IBIG (employee / employer)", peso(pag.employeeShare / freq) + " / " + peso(pag.employerShare / freq)], ["Estimated withholding tax", peso(periodTax)], ["Estimated net pay (excluding night premium)", peso(net)], ["Night-shift premium (separate estimate)", peso(nightPremium)]].map(([label, amount]) => <div key={label}><span>{label}</span><strong>{amount}</strong></div>)}</div>
      <p className="salary-hint">Enter eligible night hours and the hourly rate to estimate the extra premium. The separate estimate is not included in taxable gross or net pay; confirm eligible hours and treatment against your payslip. Freelancer contribution planning is available under Freelancer Tax; confirm payment amounts against official assessments.</p>
    </>}
    {tool === "tax" && <>
      {cardTitle("Freelancer tax planning", "Estimate annual income tax and possible late-filing costs. Mark a year as filed to remove the hypothetical penalties from the planning view.")}
      <div className="salary-form-grid"><label>Annual gross income <input type="number" min="0" step="0.01" value={annualGross} onChange={(e) => setAnnualGross(Number(e.target.value) || 0)}/></label><label>Tax method <select value={method} onChange={(e) => setMethod(e.target.value as "8_percent" | "graduated")}><option value="8_percent">8% income tax</option><option value="graduated">Graduated tax</option></select></label><label>From year <input type="number" min="2000" max="2100" value={yearFrom} onChange={(e) => setYearFrom(Number(e.target.value))}/></label><label>To year <input type="number" min="2000" max="2100" value={yearTo} onChange={(e) => setYearTo(Number(e.target.value))}/></label></div>
      <div className="salary-tool-results"><div><span>Estimated annual tax</span><strong>{peso(taxDue)}</strong></div></div>
      {cardTitle("Freelancer contribution planner", "Enter actual or planned monthly SSS, PhilHealth, and Pag-IBIG payments to see monthly and annual amounts to reserve. These inputs do not change saved income records.")}
      <div className="salary-form-grid">{([["SSS", freelancerSSS, setFreelancerSSS], ["PhilHealth", freelancerPhilHealth, setFreelancerPhilHealth], ["Pag-IBIG", freelancerPagIBIG, setFreelancerPagIBIG]] as const).map(([label, value, setValue]) => <label key={label}>{label} monthly payment (₱)<input type="number" min="0" step="0.01" value={value} onChange={(e) => { const amount = Number(e.target.value); setValue(Number.isFinite(amount) && amount >= 0 ? cents(amount) : 0); }}/></label>)}</div>
      <div className="salary-tool-results"><div><span>Monthly contributions to reserve</span><strong>{peso(monthlyFreelancerContributions)}</strong></div><div><span>Annual contributions to reserve</span><strong>{peso(annualFreelancerContributions)}</strong></div><div><span>Annual tax plus contribution reserve (planning only)</span><strong>{peso(cents(taxDue + annualFreelancerContributions))}</strong></div></div>
      <p className="salary-hint">Enter amounts from official contribution assessments or payment records. This total does not assume contributions are tax-deductible; it does not submit payments or create transactions.</p>
      <div className="salary-records">{taxYears.map((year) => { const filed = filedYears.includes(year); const penalty = computeYearPenalties(taxDue, new Date(year + 1, 3, 15), new Date(), filed); return <label key={year} className="salary-default-row"><span><strong>{year} · {peso(penalty.totalDue)}</strong><small>{filed ? "Marked filed" : penalty.daysLate + " days past due (estimate)"}</small></span><span><input type="checkbox" checked={filed} onChange={() => onChange({ filedYears: filed ? filedYears.filter((y) => y !== year) : [...filedYears, year] })}/> Filed</span></label>; })}</div>
      <p className="salary-hint">Tax figures are planning estimates, not filing advice. Actual eligibility, expenses, and filing rules may differ.</p>
    </>}
    {tool === "budget" && <>
      {cardTitle("Budget tracker", "Create income sources and divide each source into savings, bills, and spending. Choose percentage splits (100% total) or fixed amounts that equal the source income.")}
      <div className="salary-tool-results"><div><span>Total planned income</span><strong>{peso(totalIncome)}</strong></div></div>
      <div className="salary-tool-results">{(["savings", "bills", "allowance"] as const).map((key) => <div key={key}><span>{key[0].toUpperCase() + key.slice(1)} budget</span><strong>{peso(totals[key])}</strong></div>)}</div>
      {customCategoryTotal > 0 && <div className="salary-tool-results"><div><span>Other custom budgets</span><strong>{peso(customCategoryTotal)}</strong></div></div>}
      {totalIncome > 0 && <div className="salary-budget-chart" role="img" aria-label={`Budget split: savings ${peso(totals.savings)}, bills ${peso(totals.bills)}, allowance ${peso(totals.allowance)}`}>{(["savings", "bills", "allowance"] as const).map((key) => <div key={key} className={`salary-budget-${key}`} style={{width: `${Math.min(100, totals[key] / totalIncome * 100)}%`}} title={`${key}: ${peso(totals[key])}`} />)}</div>}
      <div className="salary-records">{sources.map((src) => <div className="salary-default-row" key={src.id}><span><strong>{src.name} · {peso(src.amount)}</strong><small>Savings {peso(splitAmount(src, "savings"))} · Bills {peso(splitAmount(src, "bills"))} · Allowance {peso(splitAmount(src, "allowance"))}</small></span><button type="button" onClick={async () => { if (await askConfirmation("Permanently remove the income source and its splits/categories?")) void onChange({ sources: sources.filter((x) => x.id !== src.id) }); }}>Remove</button></div>)}</div>
      {sources.map((source) => <BudgetSourceEditor key={source.id} source={source} onAction={onBudgetAction} />)}
      {!addingSource ? <button type="button" className="salary-secondary" onClick={() => setAddingSource(true)}>+ Add budget income source</button> :
        <form className="salary-form" onSubmit={async (e) => { e.preventDefault(); if (!draftSource.name.trim() || !validAmount(draftSource.amount) || !splitValid) { setSourceError("Splits must total 100% or the exact income amount."); return; } if (await onChange({ sources: [...sources, { ...draftSource, id: nextId() }] })) { setAddingSource(false); setSourceError(""); setDraftSource({ id: 0, name: "", amount: 0, savings: 20, bills: 30, allowance: 50 }); } }}>
          <div className="salary-form-grid"><label>Split method<select value={draftSource.mode ?? "percent"} onChange={(e) => { const mode = e.target.value as "percent" | "fixed"; setDraftSource({ ...draftSource, mode, savings: mode === "fixed" ? 0 : 20, bills: mode === "fixed" ? 0 : 30, allowance: mode === "fixed" ? 0 : 50 }); }}><option value="percent">Percentages</option><option value="fixed">Fixed amounts (₱)</option></select></label><label>Source name<input required value={draftSource.name} onChange={(e) => setDraftSource({ ...draftSource, name: e.target.value })}/></label><label>Monthly income<input required type="number" min="0.01" step="0.01" value={draftSource.amount || ""} onChange={(e) => setDraftSource({ ...draftSource, amount: Number(e.target.value) })}/></label>{([["savings", "Savings"], ["bills", "Bills"], ["allowance", "Allowance"]] as const).map(([key, label]) => <label key={key}>{label} {draftSource.mode === "fixed" ? "(₱)" : "(%)"}<input required type="number" min="0" max={draftSource.mode === "fixed" ? undefined : 100} step={draftSource.mode === "fixed" ? "0.01" : "1"} value={draftSource[key]} onChange={(e) => setDraftSource({ ...draftSource, [key]: Number(e.target.value) })}/></label>)}</div>
          <p className="salary-hint">Total: {draftSource.mode === "fixed" ? peso(splitTotal) + " of " + peso(draftSource.amount) : splitTotal + "% of 100%"} (must match)</p>{sourceError && <p className="salary-hint" role="alert">{sourceError}</p>}
          <div className="salary-dialog-actions"><button className="salary-secondary" type="button" onClick={() => setAddingSource(false)}>Cancel</button><button type="submit" className="salary-primary" disabled={!splitValid}>Save income source</button></div>
        </form>}
      <p className="salary-hint">Budget splits are planning estimates; they do not create transactions in other modules.</p>
    </>}
  </section>;
}
