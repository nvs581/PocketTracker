import type { V3Data, V3MonthFlow } from "@/app/v3/types";
import type { Loan } from "@/app/v2-demo/loan-demo-math";
import type { Bank } from "@/app/v2-demo/funds-demo-links";
import { initialLoans } from "@/app/v2-demo/loan-demo-data";
import { initialBanks } from "@/app/v2-demo/funds-demo-links";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const STORAGE_KEYS = {
  loans: "pockettracker:v1:loans",
  banks: "pockettracker:v1:banks",
  sampleLoaded: "pockettracker:v1:sample-loaded",
} as const;

export function buildEmptyMonths(): V3MonthFlow[] {
  const now = new Date();
  return Array.from({ length: 12 }, (_, idx) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + idx, 1));
    return {
      month: d.toISOString().slice(0, 7),
      label: SHORT_MONTHS[d.getUTCMonth()],
      income: 0,
      expenses: 0,
    };
  });
}

export function buildEmptyGuestData(googleAuthEnabled: boolean): V3Data {
  return {
    mode: "local",
    googleAuthEnabled,
    userEmail: "Local Browser",
    totals: {
      bankTotal: 0,
      fundsTotal: 0,
      outstandingLent: 0,
      monthlySalary: 0,
      monthlyExpenses: 0,
      activeLoansCount: 0,
      activePropertiesCount: 0,
      bankCount: 0,
    },
    months: buildEmptyMonths(),
    funds: [],
    activity: [],
  };
}

export function buildSampleGuestData(googleAuthEnabled: boolean): {
  data: V3Data;
  loans: Loan[];
  banks: Bank[];
} {
  const months = buildEmptyMonths().map((m, idx) => {
    const baseIncome = idx >= 6 ? 52000 + (idx % 3) * 4500 : 46000 + (idx % 2) * 3000;
    const baseExpense = idx >= 6 ? 28500 + (idx % 4) * 2800 : 25000 + (idx % 3) * 2200;
    return { ...m, income: baseIncome, expenses: baseExpense };
  });

  const bankTotal = initialBanks.reduce((s, b) => s + b.amount, 0);
  const activeLoans = initialLoans.filter((l) => l.status === "active");
  const outstandingLent = activeLoans.reduce((s, l) => s + l.principal, 0);

  const funds = [
    { id: 1, name: "Emergency Fund", code: "EF", color: "#10b981", goal: 150000, perMonth: 8000, held: 92000 },
    { id: 2, name: "Travel & Leisure", code: "TR", color: "#38bdf8", goal: 40000, perMonth: 3500, held: 24500 },
    { id: 3, name: "Tech Upgrade", code: "TU", color: "#a78bfa", goal: 60000, perMonth: 4000, held: 31000 },
  ];
  const fundsTotal = funds.reduce((s, f) => s + f.held, 0);

  const lastMonth = months[months.length - 1];
  const today = new Date().toISOString().slice(0, 10);

  return {
    loans: initialLoans,
    banks: initialBanks,
    data: {
      mode: "local",
      googleAuthEnabled,
      userEmail: "Local Browser (Sample)",
      totals: {
        bankTotal,
        fundsTotal,
        outstandingLent,
        monthlySalary: lastMonth.income,
        monthlyExpenses: lastMonth.expenses,
        activeLoansCount: activeLoans.length,
        activePropertiesCount: 1,
        bankCount: initialBanks.length,
      },
      months,
      funds,
      activity: [
        { id: "sample-1", title: "Monthly Salary", subtitle: `Salary · ${today}`, amount: lastMonth.income, sign: "+", category: "salary" },
        { id: "sample-2", title: "Groceries & Market", subtitle: `Expense · ${today}`, amount: 6450, sign: "-", category: "funds" },
        { id: "sample-3", title: "Internet & Utilities", subtitle: `Expense · ${today}`, amount: 3200, sign: "-", category: "funds" },
        { id: "sample-4", title: "Coffee & Commute", subtitle: `Allowance · ${today}`, amount: 850, sign: "-", category: "allowance" },
      ],
    },
  };
}

export function readLocalJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeLocalJson<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export function clearPocketTrackerLocalStorage(): void {
  if (typeof window === "undefined") return;
  try {
    for (const key of Object.values(STORAGE_KEYS)) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}
