import type { Expense } from "./funds-demo-links";

// V2 preview only: never shared with the production database.
export const MANUAL_EXPENSES_STORAGE_KEY = "buta:v2-demo:funds:manual-expenses:v1";

function isManualExpense(value: unknown): value is Expense {
  if (!value || typeof value !== "object") return false;
  const expense = value as Partial<Expense>;
  return (
    typeof expense.id === "number" &&
    Number.isSafeInteger(expense.id) && expense.id > 0 &&
    expense.source === "manual" &&
    typeof expense.name === "string" && expense.name.trim().length > 0 &&
    typeof expense.amount === "number" && Number.isFinite(expense.amount) && expense.amount > 0 &&
    typeof expense.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(expense.date) &&
    (expense.status === "active" || expense.status === "archived" || expense.status === "trashed")
  );
}

export function readManualDemoExpenses(raw: string | null, defaults: Expense[]): Expense[] {
  if (raw === null) return defaults;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.every(isManualExpense)) return defaults;
    const ids = value.map(expense => expense.id);
    if (new Set(ids).size !== ids.length) return defaults;
    // Only manual records belong in this store; linked loan expenses are derived from loan state.
    return value;
  } catch {
    return defaults;
  }
}


/** Save and read back immediately. A successful UI update is not proof of a successful save. */
export function writeManualDemoExpenses(
  storage: Pick<Storage, "getItem" | "setItem">,
  expenses: Expense[],
): void {
  if (!expenses.every(isManualExpense)) throw new Error("Invalid manual expense data.");
  const serialized = JSON.stringify(expenses);
  storage.setItem(MANUAL_EXPENSES_STORAGE_KEY, serialized);
  if (storage.getItem(MANUAL_EXPENSES_STORAGE_KEY) !== serialized) {
    throw new Error("Browser storage did not retain the expenses.");
  }
}
