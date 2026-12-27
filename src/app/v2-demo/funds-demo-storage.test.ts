import { describe, expect, it } from "vitest";
import { MANUAL_EXPENSES_STORAGE_KEY, readManualDemoExpenses, writeManualDemoExpenses } from "./funds-demo-storage";
import type { Expense } from "./funds-demo-links";

const defaults: Expense[] = [{ id: 2, name: "Household", amount: 500, date: "2026-10-29", status: "active", source: "manual" }];
const created: Expense = { id: 6, name: "New expense", amount: 123.45, date: "2026-11-01", status: "active", source: "manual" };

describe("Funds demo manual expense persistence", () => {
  it("uses sample defaults when nothing has been saved", () => {
    expect(readManualDemoExpenses(null, defaults)).toEqual(defaults);
  });
  it("restores new records and their archive/trash statuses after refresh or navigation", () => {
    const records: Expense[] = [created, { ...defaults[0], status: "archived" }, { ...created, id: 7, status: "trashed" }];
    expect(readManualDemoExpenses(JSON.stringify(records), defaults)).toEqual(records);
    expect(readManualDemoExpenses("[]", defaults)).toEqual([]);
  });
  it("ignores corrupted, duplicate or loan-linked browser data", () => {
    expect(readManualDemoExpenses("{invalid", defaults)).toEqual(defaults);
    expect(readManualDemoExpenses(JSON.stringify([created, created]), defaults)).toEqual(defaults);
    expect(readManualDemoExpenses(JSON.stringify([{ ...created, source: "loan" }]), defaults)).toEqual(defaults);
    expect(readManualDemoExpenses(JSON.stringify([{ ...created, amount: -5 }]), defaults)).toEqual(defaults);
  });
  it("writes immediately and restores expenses after simulated refresh and module remount", () => {
    const values = new Map<string, string>();
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
    };
    const afterAdd = [created, ...defaults];
    writeManualDemoExpenses(storage, afterAdd);
    expect(storage.getItem(MANUAL_EXPENSES_STORAGE_KEY)).toBe(JSON.stringify(afterAdd));
    expect(readManualDemoExpenses(storage.getItem(MANUAL_EXPENSES_STORAGE_KEY), defaults)).toEqual(afterAdd);
    const afterArchive = afterAdd.map(item => item.id === created.id ? { ...item, status: "archived" as const } : item);
    writeManualDemoExpenses(storage, afterArchive);
    expect(readManualDemoExpenses(storage.getItem(MANUAL_EXPENSES_STORAGE_KEY), defaults)).toEqual(afterArchive);
  });
  it("rejects a storage write that cannot be read back, rather than falsely reporting saved", () => {
    const storage = { getItem: (_key: string) => null, setItem: (_key: string, _value: string) => {} };
    expect(() => writeManualDemoExpenses(storage, [created])).toThrow("did not retain");
    expect(() => writeManualDemoExpenses(storage, [{ ...created, amount: 0 }])).toThrow("Invalid manual");
  });
});
