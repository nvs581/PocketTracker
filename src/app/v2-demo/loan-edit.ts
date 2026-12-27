import type { PaymentFrequency } from "./loan-demo-math";

export type EditableLoanFields = {
  name: string;
  middleman: string;
  paymentFrequency: PaymentFrequency;
};

/** Validate editable metadata, never outstanding principal or saved transactions. */
export function validateLoanEdit(input: unknown): EditableLoanFields {
  if (!input || typeof input !== "object") throw new Error("Enter valid loan details.");
  const value = input as Record<string, unknown>;
  if (typeof value.name !== "string" || !value.name.trim() ||
      value.name.length > 100 || value.name.trim().startsWith("[Consolidated] ")) {
    throw new Error("Enter a valid borrower or loan name (100 characters or fewer).");
  }
  if (typeof value.middleman !== "string" || value.middleman.length > 100) {
    throw new Error("Enter a middleman name of 100 characters or fewer.");
  }
  if (value.paymentFrequency !== "monthly" && value.paymentFrequency !== "semi_monthly") {
    throw new Error("Select Monthly or Semi-monthly interest payments.");
  }
  return {
    name: value.name.trim(),
    middleman: value.middleman.trim(),
    paymentFrequency: value.paymentFrequency,
  };
}

/** Do not reset an active semi-monthly schedule when editing a name only. */
export function scheduleStartAfterEdit(
  currentFrequency: PaymentFrequency,
  currentStart: string | undefined,
  selectedFrequency: PaymentFrequency,
  effectiveToday: string,
): string | undefined {
  if (selectedFrequency === currentFrequency) return currentStart;
  return selectedFrequency === "semi_monthly" ? effectiveToday : undefined;
}
