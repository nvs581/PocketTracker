import type { Loan } from "./loan-demo-math";
import { nextMonthlyPaymentDate, roundMoney } from "./loan-demo-math";

/**
 * Semi-monthly means two interest installments on the 15th and last day of
 * each calendar month. It changes collection timing, NOT the monthly rate.
 * Unpaid interest is an estimate, not a posted loan transaction.
 */
type ScheduledLoan = Pick<Loan, "issued" | "interestScheduleStart" | "balance" | "interestRate" | "entries">;
export type SemiMonthlySummary = {
  nextDue: string;
  unpaidInterest: number;
  interestPaidThisMonth: number;
  scheduledThisMonth: number;
  remainingThisMonth: number;
  firstInstallment: number;
  secondInstallment: number;
};

function validDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value + "T00:00:00Z")) &&
    new Date(value + "T00:00:00Z").toISOString().slice(0, 10) === value;
}

function monthCutoffs(month: string): [string, string] {
  const [year, index] = month.split("-").map(Number);
  const end = new Date(Date.UTC(year, index, 0)).getUTCDate();
  return [month + "-15", month + "-" + String(end).padStart(2, "0")];
}

function nextMonth(month: string): string {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index, 1)).toISOString().slice(0, 7);
}

/** Reconstruct principal immediately before a scheduled cutoff from saved transactions. */
function principalAtCutoff(loan: ScheduledLoan, cutoff: string): number {
  return Math.max(0, roundMoney(loan.balance + loan.entries.reduce((total, entry) => {
    if (entry.date < cutoff) return total;
    if (entry.type === "principal_payment") return total + entry.amount;
    if (entry.type === "additional_principal") return total - entry.amount;
    return total;
  }, 0)));
}

export function semiMonthlySummary(loan: ScheduledLoan, asOf: string): SemiMonthlySummary {
  const start = loan.interestScheduleStart ?? loan.issued;
  if (!validDate(start) || !validDate(asOf)) throw new Error("Invalid loan schedule date.");
  const monthInterest = roundMoney(Math.max(0, loan.balance) * loan.interestRate / 100);
  const firstInstallment = roundMoney(monthInterest / 2);
  const secondInstallment = roundMoney(monthInterest - firstInstallment);
  const paid = loan.entries
    .filter((entry) => entry.type === "interest_payment" && entry.date > start && entry.date <= asOf)
    .reduce((sum, entry) => sum + entry.amount, 0);
  const interestPaidThisMonth = roundMoney(loan.entries
    .filter((entry) => entry.type === "interest_payment" && entry.date > start && entry.date <= asOf && entry.date.slice(0, 7) === asOf.slice(0, 7))
    .reduce((sum, entry) => sum + entry.amount, 0));

  // Walk only relevant periods, never retroactively charge dates before the
  // user selected this schedule. Payments may cover overdue installments.
  let month = start.slice(0, 7);
  let accrued = 0;
  let overdueDate = "";
  let firstFutureDate = "";
  let scheduledThisMonth = 0;
  const endMonth = nextMonth(asOf.slice(0, 7));
  for (let count = 0; count < 1200 && month <= endMonth; count++) {
    const [first, second] = monthCutoffs(month);
    for (const [index, cutoff] of [first, second].entries()) {
      if (cutoff <= start) continue;
      const monthly = roundMoney(principalAtCutoff(loan, cutoff) * loan.interestRate / 100);
      const amount = index === 0 ? roundMoney(monthly / 2) : roundMoney(monthly - roundMoney(monthly / 2));
      if (month === asOf.slice(0, 7)) scheduledThisMonth = roundMoney(scheduledThisMonth + amount);
      if (cutoff <= asOf) {
        accrued = roundMoney(accrued + amount);
        if (!overdueDate && accrued > roundMoney(paid) + 0.000001) overdueDate = cutoff;
      } else if (!firstFutureDate) {
        firstFutureDate = cutoff;
      }
    }
    month = nextMonth(month);
  }
  const unpaidInterest = roundMoney(Math.max(0, accrued - paid));
  return {
    nextDue: unpaidInterest > 0 ? overdueDate : firstFutureDate,
    unpaidInterest,
    interestPaidThisMonth,
    scheduledThisMonth,
    remainingThisMonth: roundMoney(Math.max(0, scheduledThisMonth - interestPaidThisMonth)),
    firstInstallment, secondInstallment,
  };
}

export function loanNextPaymentDate(loan: Loan, asOf: string): string {
  if (loan.paymentFrequency === "semi_monthly") {
    return semiMonthlySummary(loan, asOf).nextDue;
  }
  // Reuse the original monthly due date logic without changing its behavior.
  return loan.due ?? nextMonthlyPaymentDate(loan.issued, loan.entries);
}
