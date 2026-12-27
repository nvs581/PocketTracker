import { describe, expect, it } from "vitest";
import { applyBudgetActionToDemo, budgetCategoryAmount, budgetTotal, normalizedBudgetSource } from "./v2-budget-parity";

const original = {
  id: 1, name: "Legacy income", amount: 25000, savings: 0, bills: 0, allowance: 0,
  splits: [{ id: 11, label: "First cutoff", amount: 15000 }, { id: 12, label: "Second cutoff", amount: 10000 }],
  categories: [
    { id: 21, name: "Transport", value: 10, mode: "percent" as const, cutoffSplitCount: 0, hex: "#222222" },
    { id: 22, name: "Insurance", value: 2000, mode: "fixed" as const, cutoffSplitCount: 0, hex: "#333333" },
  ],
};
describe("original Budget Tracker structures", () => {
  it("includes all original split income", () => expect(budgetTotal(original)).toBe(25000));
  it("supports arbitrary percentage and fixed custom categories", () => {
    expect(budgetCategoryAmount(original, original.categories[0])).toBe(2500);
    expect(budgetCategoryAmount(original, original.categories[1])).toBe(2000);
  });
  it("preserves custom structures when renaming or changing a split", () => {
    const renamed = applyBudgetActionToDemo([original], { action: "budget-source-rename", sourceId: 1, name: "Renamed" }, 40);
    expect(renamed[0].categories).toEqual(original.categories);
    const updated = applyBudgetActionToDemo(renamed, {
      action: "budget-split-update", splitId: 12, label: "Second half", amount: 12500,
    }, 41);
    expect(updated[0].amount).toBe(27500);
    expect(updated[0].splits?.find((split) => split.id === 12)?.amount).toBe(12500);
    expect(budgetTotal(updated[0])).toBe(27500);
  });
  it("creates and removes a custom category without overwriting existing ones", () => {
    const next = applyBudgetActionToDemo([original], {
      action: "budget-category-create", sourceId: 1,
      name: "Travel", mode: "fixed", value: 1000, cutoffSplitCount: 0,
    }, 99);
    expect(next[0].categories).toHaveLength(3);
    const restored = applyBudgetActionToDemo(next, { action: "budget-category-delete", categoryId: 99 }, 100);
    expect(restored[0].categories).toEqual(original.categories);
  });
  it("normalizes simple V2 budget plans without erasing amounts", () => {
    const simple = normalizedBudgetSource({ id: 2, name: "Simple", amount: 10000,
      savings: 20, bills: 30, allowance: 50, mode: "percent" });
    expect(simple.splits).toHaveLength(1);
    expect(simple.categories).toHaveLength(3);
    expect(budgetTotal(simple)).toBe(10000);
  });
});
