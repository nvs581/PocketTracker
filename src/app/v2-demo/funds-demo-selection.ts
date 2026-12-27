import type { Expense } from "./funds-demo-links";

/** Selection can include loan-linked rows for review; staging bulk changes cannot. */
export function expenseSelection(visible: readonly Expense[], selectedIds: readonly number[], staging: boolean) {
  const selected = visible.filter((expense) => selectedIds.includes(expense.id));
  const actionable = staging ? selected.filter((expense) => expense.source === "manual") : selected;
  return { selected, actionable, linkedOnlyCount: staging ? selected.length - actionable.length : 0 };
}

export function selectVisibleExpenseIds(visible: readonly Expense[], checked: boolean): number[] {
  return checked ? visible.map((expense) => expense.id) : [];
}

export function toggleExpenseId(ids: readonly number[], id: number, checked: boolean): number[] {
  return checked ? [...new Set([...ids, id])] : ids.filter((value) => value !== id);
}
