import { describe, expect, it } from "vitest";
import type { Expense } from "./funds-demo-links";
import { expenseSelection, selectVisibleExpenseIds, toggleExpenseId } from "./funds-demo-selection";

const manual: Expense = { id: 5, name: "Rent", amount: 1200, date: "2026-11-01", status: "active", source: "manual" };
const linked: Expense = { id: 8, name: "Loan advance", amount: 2000, date: "2026-11-01", status: "active", source: "loan" };
const visible = [manual, linked];

describe("Funds expense checkbox selection", () => {
  it("selects every visible expense including loan-linked rows", () => {
    expect(selectVisibleExpenseIds(visible, true)).toEqual([5, 8]);
    expect(selectVisibleExpenseIds(visible, false)).toEqual([]);
  });

  it("toggles individual rows without duplicate IDs", () => {
    expect(toggleExpenseId([], linked.id, true)).toEqual([8]);
    expect(toggleExpenseId([8], linked.id, true)).toEqual([8]);
    expect(toggleExpenseId([5, 8], linked.id, false)).toEqual([5]);
  });

  it("keeps staging loan-linked selections view-only", () => {
    const result = expenseSelection(visible, [5, 8], true);
    expect(result.selected.map(({ id }) => id)).toEqual([5, 8]);
    expect(result.actionable.map(({ id }) => id)).toEqual([5]);
    expect(result.linkedOnlyCount).toBe(1);
  });

  it("allows a loan-only selection but prevents staging bulk mutations", () => {
    const result = expenseSelection(visible, [8], true);
    expect(result.selected.map(({ id }) => id)).toEqual([8]);
    expect(result.actionable).toEqual([]);
    expect(result.linkedOnlyCount).toBe(1);
  });

  it("preserves local demo actions for linked expenses", () => {
    const result = expenseSelection(visible, [5, 8], false);
    expect(result.actionable.map(({ id }) => id)).toEqual([5, 8]);
    expect(result.linkedOnlyCount).toBe(0);
  });
});
