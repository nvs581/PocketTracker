/** Categories used by the six Salary Allocations filter tabs. */
export type SalaryAllocationCategory =
  | "Savings" | "Loan" | "Internet" | "Electricity" | "Allowance" | "Others";

export type RecurringAllocationRule = {
  name: string;
  category: string;
  section?: "bills" | "goals";
  subtype?: string;
};

const CATEGORY_NAMES: ReadonlySet<string> = new Set<SalaryAllocationCategory>([
  "Savings", "Loan", "Internet", "Electricity", "Allowance", "Others",
]);

/** Names identify recurring items; the Salary filter uses a separate category. */
export function recurringAllocationCategory(
  section: "bills" | "goals",
  subtype: string,
): Extract<SalaryAllocationCategory, "Savings" | "Internet" | "Electricity" | "Others"> {
  if (section === "goals") return "Savings";
  if (subtype.toLowerCase() === "internet") return "Internet";
  if (subtype.toLowerCase() === "electricity") return "Electricity";
  // Subscription, water, gas, insurance, and other bills use Others.
  return "Others";
}

/**
 * Read-only compatibility for Salary allocations saved before category mapping
 * was fixed. Keep their original amounts, IDs, and stored categories unchanged.
 */
export function visibleSalaryAllocationCategory(
  allocation: { category: string; destination?: string; notes?: string },
  rules: readonly RecurringAllocationRule[],
): string {
  if (CATEGORY_NAMES.has(allocation.category)) return allocation.category;

  const notes = allocation.notes ?? "";
  if (notes === "Savings Goal") return "Savings";
  if (notes === "Freelance Defaults") return "Others";

  if (notes === "Bills & Subscriptions" || notes.startsWith("Recurring default: ")) {
    const itemName = allocation.destination || allocation.category;
    const rule = rules.find((r) => r.name === itemName);
    if (rule) {
      const section = rule.section ?? (rule.category === "Savings" ? "goals" : "bills");
      const subtype = rule.subtype ??
        (rule.category === "Internet" ? "internet" :
          rule.category === "Electricity" ? "electricity" : "other");
      return recurringAllocationCategory(section, subtype);
    }
    // The rule may have been deleted; keep the item visible in Others.
    return "Others";
  }

  // Unrelated original-app allocations are not silently reclassified.
  return allocation.category;
}
