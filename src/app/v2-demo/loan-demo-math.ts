export type LoanStatus = "active" | "completed" | "archived" | "trashed";
export type LoanKind = "to_others" | "to_self";
export type PaymentFrequency = "monthly" | "semi_monthly";
export type EntryKind = "principal_payment" | "interest_payment" | "additional_principal";
export type Entry = {
  id?: number;
  date: string;
  amount: number;
  type: EntryKind;
  notes?: string;
};
export type Loan = {
  id: number;
  consolidated?: boolean;
  canUnconsolidate?: boolean;
  name: string;
  middleman?: string;
  type: LoanKind;
  status: LoanStatus;
  initialPrincipal: number;
  principal: number;
  balance: number;
  interestRate: number;
  paymentFrequency?: PaymentFrequency; // Existing records default to monthly.
  interestScheduleStart?: string; // Effective date; prevents retroactive accrual.
  interestEarned: number;
  fromBalance: boolean;
  issued: string;
  due?: string;
  entries: Entry[];
};

export type DemoOperation =
  | { kind: "payment"; principal: number; interest: number; date: string; notes?: string }
  | { kind: "advance"; amount: number; date: string; notes?: string };

export const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Preserve the original app's one-payment-per-month rule.
 * New loans are due one calendar month after issue; after a recorded payment,
 * the next date is one calendar month after the latest payment.
 * Adding principal does not move the payment date.
 *
 * UTC dates and clamping avoid Jan 31 rolling into March.
 */
export function nextMonthlyPaymentDate(
  issued: string,
  entries: readonly Pick<Entry, "date" | "type">[] = [],
): string {
  const payments = entries
    .filter((entry) => entry.type === "principal_payment" || entry.type === "interest_payment")
    .map((entry) => entry.date)
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date + "T00:00:00Z")))
    .sort();
  const anchor = payments.at(-1) ?? issued;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) throw new Error("Invalid loan date.");
  const start = new Date(anchor + "T00:00:00Z");
  if (Number.isNaN(start.getTime()) || start.toISOString().slice(0, 10) !== anchor)
    throw new Error("Invalid loan date.");
  const year = start.getUTCFullYear();
  const month = start.getUTCMonth() + 1;
  const day = Math.min(
    start.getUTCDate(),
    new Date(Date.UTC(year, month + 1, 0)).getUTCDate(),
  );
  return new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
}


/** Estimated next-cycle interest, based on the remaining principal. */
export function estimatedMonthlyInterest(loan: Pick<Loan, "balance" | "interestRate">): number {
  return roundMoney(loan.balance * loan.interestRate / 100);
}

function validMoney(value: number) {
  return Number.isFinite(value) && value >= 0 && Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
}

export function applyDemoOperation(loan: Loan, operation: DemoOperation): Loan {
  if (loan.status !== "active") throw new Error("Only active loans can be updated.");
  const date = operation.date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(date + "T00:00:00Z").getTime()) || new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date) {
    throw new Error("Choose a valid transaction date.");
  }
  const notes = operation.notes?.trim() || undefined;
  if (operation.kind === "advance") {
    const { amount } = operation;
    if (!validMoney(amount) || amount <= 0) throw new Error("Enter a positive additional principal amount.");
    return {
      ...loan,
      principal: roundMoney(loan.principal + amount),
      balance: roundMoney(loan.balance + amount),
      entries: [{ date, amount, type: "additional_principal", notes }, ...loan.entries],
    };
  }
  const { principal, interest } = operation;
  if (!validMoney(principal) || !validMoney(interest) || (principal === 0 && interest === 0)) {
    throw new Error("Enter a positive principal or interest payment with at most two decimal places.");
  }
  if (principal > roundMoney(loan.balance)) throw new Error("Principal payment exceeds the remaining balance.");
  const nextBalance = roundMoney(loan.balance - principal);
  const newEntries: Entry[] = [
    ...(principal > 0 ? [{ date, amount: principal, type: "principal_payment" as const, notes }] : []),
    ...(interest > 0 ? [{ date, amount: interest, type: "interest_payment" as const, notes }] : []),
  ];
  return {
    ...loan,
    balance: nextBalance,
    interestEarned: roundMoney(loan.interestEarned + interest),
    status: "active", // Original BuTA marks completion explicitly, not on repayment.
    entries: [...newEntries, ...loan.entries],
  };
}
