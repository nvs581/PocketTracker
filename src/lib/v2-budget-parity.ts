export type BudgetSplit = { id: number; label: string; amount: number };
export type BudgetCategory = {
  id: number; name: string; value: number; mode: "percent" | "fixed";
  cutoffSplitCount: number; hex: string;
};
export type BudgetSource = {
  id: number; name: string; amount: number; savings: number; bills: number;
  allowance: number; mode?: "percent" | "fixed";
  splits?: BudgetSplit[]; categories?: BudgetCategory[];
};
export type BudgetAction =
  | { action: "budget-source-rename"; sourceId: number; name: string }
  | { action: "budget-split-create"; sourceId: number; label: string; amount: number }
  | { action: "budget-split-update"; splitId: number; label: string; amount: number }
  | { action: "budget-split-delete"; splitId: number }
  | { action: "budget-category-create"; sourceId: number; name: string; value: number; mode: "percent" | "fixed"; cutoffSplitCount: number }
  | { action: "budget-category-update"; categoryId: number; name: string; value: number; mode: "percent" | "fixed"; cutoffSplitCount: number }
  | { action: "budget-category-delete"; categoryId: number };

export const budgetTotal = (source: BudgetSource) =>
  source.splits ? source.splits.reduce((sum, split) => sum + split.amount, 0) : source.amount;

export function budgetCategoryAmount(source: BudgetSource, category: BudgetCategory): number {
  const splitTotal = budgetTotal(source);
  return category.mode === "fixed"
    ? category.value : Math.round(splitTotal * category.value) / 100;
}

export function normalizedBudgetSource(source: BudgetSource): BudgetSource {
  if (source.splits && source.categories) return source;
  const ids = [-3, -2, -1];
  return {
    ...source,
    splits: source.splits ?? [{ id: -1, label: "Monthly income", amount: source.amount }],
    categories: source.categories ?? ([
      ["Savings", source.savings, "#2aa89a"],
      ["Bills", source.bills, "#f97316"],
      ["Allowance", source.allowance, "#a78bfa"],
    ] as const).map(([name, value, hex], index) => ({
      id: ids[index], name, value, hex, mode: source.mode ?? "percent", cutoffSplitCount: 0,
    })),
  };
}

/** Browser-only demo model for the same editing workflows as staging. */
export function applyBudgetActionToDemo(
  sources: readonly BudgetSource[], action: BudgetAction, newId: number,
): BudgetSource[] {
  return sources.map(normalizedBudgetSource).map((source) => {
    const splits = source.splits!;
    const categories = source.categories!;
    switch (action.action) {
      case "budget-source-rename":
        return source.id === action.sourceId ? { ...source, name: action.name } : source;
      case "budget-split-create":
        return source.id === action.sourceId ? {
          ...source, amount: source.amount + action.amount,
          splits: [...splits, { id: newId, label: action.label, amount: action.amount }],
        } : source;
      case "budget-split-update": {
        const previous = splits.find((split) => split.id === action.splitId);
        return previous ? { ...source,
          amount: source.amount - previous.amount + action.amount,
          splits: splits.map((split) => split.id === action.splitId
            ? { ...split, label: action.label, amount: action.amount } : split),
        } : source;
      }
      case "budget-split-delete": {
        const previous = splits.find((split) => split.id === action.splitId);
        return previous ? { ...source,
          amount: source.amount - previous.amount,
          splits: splits.filter((split) => split.id !== action.splitId),
        } : source;
      }
      case "budget-category-create":
        return source.id === action.sourceId ? { ...source,
          categories: [...categories, { id: newId, name: action.name, value: action.value,
            mode: action.mode, cutoffSplitCount: action.cutoffSplitCount, hex: "#64748b" }],
        } : source;
      case "budget-category-update":
        return { ...source, categories: categories.map((category) =>
          category.id === action.categoryId ? { ...category, name: action.name,
            value: action.value, mode: action.mode, cutoffSplitCount: action.cutoffSplitCount,
          } : category) };
      case "budget-category-delete":
        return { ...source, categories: categories.filter((category) => category.id !== action.categoryId) };
    }
  });
}
