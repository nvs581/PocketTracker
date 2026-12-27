export const SALARY_DEMO_STORAGE_KEY = "buta-v2-salary-demo-v1";
export const ALLOWANCE_DEMO_STORAGE_KEY = "buta-v2-allowance-demo-v1";

export type SalaryForAllowance = {
  status: string;
  month: string;
  allocations: { category: string; amount: number }[];
};
export type AllowanceExpenseDemo = {
  id: number;
  month: string;
  name: string;
  amount: number;
  date: string;
  notes: string;
  paymentMethod: "Physical" | "Online";
  provider: string;
  exceededSource: string;
};
export type AllowanceMonthDemo = {
  month: string;
  pool: number;
  spent: number;
  remaining: number;
  expenses: AllowanceExpenseDemo[];
};

const money = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const validMoney = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n > 0 &&
  Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;

// Mirrors the fictional Allowance allocation in the initial Salary V2 sample.
// Once Salary is saved, its actual browser data replaces this fallback.
const sampleSalary: SalaryForAllowance[] = [
  { status: "active", month: "2026-11",
    allocations: [{ category: "Allowance", amount: 12000 }] },
  { status: "active", month: "2026-10",
    allocations: [{ category: "Allowance", amount: 3500 }] },
];

export function readSalaryForAllowance(raw: string | null): SalaryForAllowance[] {
  if (raw === null) return sampleSalary;
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== "object" || !("records" in value) ||
    !Array.isArray(value.records)) throw new Error("Invalid Salary demo data");
  const records = value.records as unknown[];
  if (!records.every((record) => record && typeof record === "object" &&
    "status" in record && typeof record.status === "string" &&
    "month" in record && typeof record.month === "string" &&
    "allocations" in record && Array.isArray(record.allocations) &&
    record.allocations.every((a: unknown) => a && typeof a === "object" &&
      "category" in a && typeof a.category === "string" &&
      "amount" in a && typeof a.amount === "number"))) {
    throw new Error("Invalid Salary allocations");
  }
  return records as SalaryForAllowance[];
}

/** Fictional expense examples across two salary-funded months. */
export function createAllowanceSampleExpenses(): AllowanceExpenseDemo[] {
  return [
    { id: -201, month: "2026-11", name: "Demo groceries", amount: 2400, date: "2026-11-01",
      notes: "Weekly household items", paymentMethod: "Physical", provider: "", exceededSource: "" },
    { id: -202, month: "2026-11", name: "Demo transport", amount: 950, date: "2026-11-01",
      notes: "Commuting", paymentMethod: "Online", provider: "Demo wallet", exceededSource: "" },
    { id: -203, month: "2026-11", name: "Demo device purchase", amount: 8400, date: "2026-11-02",
      notes: "Fictional large purchase", paymentMethod: "Online", provider: "Demo bank", exceededSource: "" },
    { id: -204, month: "2026-11", name: "Demo lunch and supplies", amount: 1600, date: "2026-11-02",
      notes: "Example over-budget expense; extra funds are fictional", paymentMethod: "Physical",
      provider: "", exceededSource: "DEMO extra savings (not a real transfer)" },
    { id: -205, month: "2026-10", name: "Demo pharmacy", amount: 1350, date: "2026-10-28",
      notes: "October example", paymentMethod: "Physical", provider: "", exceededSource: "" },
    { id: -206, month: "2026-10", name: "Demo online subscription", amount: 500, date: "2026-10-29",
      notes: "October online purchase", paymentMethod: "Online", provider: "Demo wallet", exceededSource: "" },
  ];
}

export function readAllowanceExpenses(raw: string | null): AllowanceExpenseDemo[] {
  if (raw === null) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every((x) => x && typeof x === "object" &&
    typeof x.id === "number" && typeof x.month === "string" && monthPattern.test(x.month) &&
    typeof x.name === "string" && validMoney(x.amount) && typeof x.date === "string" &&
    typeof x.notes === "string" && ["Physical", "Online"].includes(x.paymentMethod) &&
    typeof x.provider === "string" && typeof x.exceededSource === "string")) {
    throw new Error("Invalid saved allowance expenses");
  }
  return parsed as AllowanceExpenseDemo[];
}

export function writeAllowanceExpenses(storage: Pick<Storage, "getItem" | "setItem">, expenses: AllowanceExpenseDemo[]) {
  const encoded = JSON.stringify(expenses);
  storage.setItem(ALLOWANCE_DEMO_STORAGE_KEY, encoded);
  if (storage.getItem(ALLOWANCE_DEMO_STORAGE_KEY) !== encoded) {
    throw new Error("Allowance save verification failed");
  }
}

export function buildAllowanceMonths(
  salary: SalaryForAllowance[], expenses: AllowanceExpenseDemo[]
): AllowanceMonthDemo[] {
  const months = new Map<string, AllowanceMonthDemo>();
  const entry = (month: string): AllowanceMonthDemo => {
    const existing = months.get(month);
    if (existing) return existing;
    const created = { month, pool: 0, spent: 0, remaining: 0, expenses: [] as AllowanceExpenseDemo[] };
    months.set(month, created);
    return created;
  };
  for (const record of salary) {
    // Same source-of-truth rule as getAllowanceMonths in src/lib/queries.ts:
    // archived and trashed salary allocations do not fund current allowance.
    if (record.status !== "active" || !monthPattern.test(record.month)) continue;
    for (const allocation of record.allocations) {
      if (allocation.category === "Allowance" && validMoney(allocation.amount)) {
        const row = entry(record.month);
        row.pool = money(row.pool + allocation.amount);
      }
    }
  }
  for (const expense of expenses) {
    if (!monthPattern.test(expense.month) || !validMoney(expense.amount)) continue;
    const row = entry(expense.month);
    row.spent = money(row.spent + expense.amount);
    row.expenses.push(expense);
  }
  return [...months.values()].map((row) => ({
    ...row, remaining: money(row.pool - row.spent),
    expenses: row.expenses.sort((a, b) => b.date.localeCompare(a.date)),
  })).sort((a, b) => b.month.localeCompare(a.month));
}
