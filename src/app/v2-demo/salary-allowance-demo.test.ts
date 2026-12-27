import { describe, expect, it } from "vitest";
import {
  ALLOWANCE_DEMO_STORAGE_KEY, buildAllowanceMonths, createAllowanceSampleExpenses, readAllowanceExpenses,
  readSalaryForAllowance, writeAllowanceExpenses, type AllowanceExpenseDemo,
} from "./salary-allowance-demo";

const expense: AllowanceExpenseDemo = {
  id: 1, month: "2026-11", name: "Groceries", amount: 1500, date: "2026-11-02",
  notes: "", paymentMethod: "Physical", provider: "", exceededSource: "",
};

describe("Salary → Allowance V2 demo", () => {
  it("rolls up multiple active salary allocations by month without including archives or bin", () => {
    const salary = readSalaryForAllowance(JSON.stringify({ records: [
      { status: "active", month: "2026-11", allocations: [{ category: "Allowance", amount: 1200 }, { category: "Savings", amount: 500 }] },
      { status: "active", month: "2026-11", allocations: [{ category: "Allowance", amount: 800 }] },
      { status: "archived", month: "2026-11", allocations: [{ category: "Allowance", amount: 900 }] },
      { status: "trashed", month: "2026-11", allocations: [{ category: "Allowance", amount: 900 }] },
    ] }));
    const [month] = buildAllowanceMonths(salary, [expense]);
    expect(month).toMatchObject({ month: "2026-11", pool: 2000, spent: 1500, remaining: 500 });
  });
  it("updates amounts when salary allocations are removed and retains over-budget expenses", () => {
    const rows = buildAllowanceMonths([{ status: "active", month: "2026-11", allocations: [] }], [expense]);
    expect(rows[0].remaining).toBe(-1500);
    expect(rows[0].expenses).toHaveLength(1);
  });
  it("shows expense-only historical months and the initial salary sample", () => {
    expect(buildAllowanceMonths(readSalaryForAllowance(null), [expense])[0].remaining).toBe(10500);
    expect(buildAllowanceMonths([], [{ ...expense, month: "2026-10" }])[0].month).toBe("2026-10");
  });
  it("rejects corrupted storage rather than silently resetting data", () => {
    expect(() => readSalaryForAllowance("{}")).toThrow();
    expect(() => readAllowanceExpenses("{broken")).toThrow();
  });
  it("includes seeded October and November expenses with visible over-budget example", () => {
    const examples = createAllowanceSampleExpenses();
    expect(examples).toHaveLength(6);
    expect(readAllowanceExpenses(JSON.stringify(examples))).toEqual(examples);
    const rows = buildAllowanceMonths(readSalaryForAllowance(null), examples);
    expect(rows).toHaveLength(2);
    const november = rows.find((row) => row.month === "2026-11");
    const october = rows.find((row) => row.month === "2026-10");
    expect(november).toMatchObject({ pool: 12000, spent: 13350, remaining: -1350 });
    expect(november?.expenses.some((e) => e.exceededSource.length > 0)).toBe(true);
    expect(october).toMatchObject({ pool: 3500, spent: 1850, remaining: 1650 });
  });
  it("immediately saves and reads back expenses, surfacing storage failures", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
    };
    writeAllowanceExpenses(storage, [expense]);
    expect(readAllowanceExpenses(storage.getItem(ALLOWANCE_DEMO_STORAGE_KEY))).toEqual([expense]);
    expect(() => writeAllowanceExpenses({ getItem: () => null, setItem: () => {} }, [expense])).toThrow();
  });
});
