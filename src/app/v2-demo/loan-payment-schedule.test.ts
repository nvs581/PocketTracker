import { describe, expect, it } from "vitest";
import { applyDemoOperation, type Loan } from "./loan-demo-math";
import { loanNextPaymentDate, semiMonthlySummary } from "./loan-payment-schedule";

const loan: Loan = {
  id: 1, name: "Test Borrower", type: "to_others", status: "active",
  initialPrincipal: 20000, principal: 20000, balance: 20000,
  interestRate: 5, paymentFrequency: "semi_monthly",
  interestScheduleStart: "2026-11-01",
  interestEarned: 0, fromBalance: false, issued: "2026-11-01", entries: [],
};

describe("Semi-monthly loan interest tracking", () => {
  it("splits monthly interest equally across 15th and month-end", () => {
    const summary = semiMonthlySummary(loan, "2026-11-14");
    expect(summary.firstInstallment).toBe(500);
    expect(summary.secondInstallment).toBe(500);
    expect(summary.scheduledThisMonth).toBe(1000);
    expect(summary.nextDue).toBe("2026-11-15");
    expect(summary.unpaidInterest).toBe(0);
  });

  it("preserves unpaid interest and does not advance the date after a half payment", () => {
    const updated = applyDemoOperation(loan, { kind: "payment", principal: 0, interest: 300, date: "2026-11-15" });
    expect(updated.balance).toBe(20000);
    expect(updated.interestEarned).toBe(300);
    const summary = semiMonthlySummary(updated, "2026-11-15");
    expect(summary.unpaidInterest).toBe(200);
    expect(summary.nextDue).toBe("2026-11-15");
    expect(summary.interestPaidThisMonth).toBe(300);
    expect(summary.remainingThisMonth).toBe(700);
  });

  it("advances to month-end only when the first installment is fully paid", () => {
    const updated = applyDemoOperation(loan, { kind: "payment", principal: 0, interest: 500, date: "2026-11-15" });
    expect(loanNextPaymentDate(updated, "2026-11-15")).toBe("2026-11-30");
    expect(semiMonthlySummary(updated, "2026-11-30").unpaidInterest).toBe(500);
    const settled = applyDemoOperation(updated, { kind: "payment", principal: 0, interest: 500, date: "2026-11-30" });
    expect(loanNextPaymentDate(settled, "2026-11-30")).toBe("2026-12-15");
    expect(semiMonthlySummary(settled, "2026-11-30").unpaidInterest).toBe(0);
  });

  it("carries remaining interest into following month without touching principal", () => {
    const partlyPaid = applyDemoOperation(loan, { kind: "payment", principal: 0, interest: 300, date: "2026-11-15" });
    expect(semiMonthlySummary(partlyPaid, "2026-11-30").unpaidInterest).toBe(700);
    expect(semiMonthlySummary(partlyPaid, "2026-12-15").unpaidInterest).toBe(1200);
  });

  it("uses balances before each cutoff when principal changes between cutoffs", () => {
    const repaid = applyDemoOperation(loan, { kind: "payment", principal: 1000, interest: 0, date: "2026-11-20" });
    const summary = semiMonthlySummary(repaid, "2026-11-30");
    expect(summary.scheduledThisMonth).toBe(975);
    expect(summary.firstInstallment).toBe(475);
    expect(summary.secondInstallment).toBe(475);
    expect(repaid.balance).toBe(19000);
  });

  it("does not retroactively charge a converted loan for earlier cutoffs", () => {
    const converted = { ...loan, issued: "2026-09-01", interestScheduleStart: "2026-11-20" };
    const summary = semiMonthlySummary(converted, "2026-11-20");
    expect(summary.unpaidInterest).toBe(0);
    expect(summary.scheduledThisMonth).toBe(500);
    expect(summary.nextDue).toBe("2026-11-30");
  });

  it("handles February and odd-centavos installment rounding", () => {
    const odd = { ...loan, issued: "2028-02-01", interestScheduleStart: "2028-02-01", balance: 100.01, interestRate: 1 };
    const summary = semiMonthlySummary(odd, "2028-02-15");
    expect(summary.nextDue).toBe("2028-02-15");
    expect(summary.firstInstallment + summary.secondInstallment).toBe(1);
    const paid = applyDemoOperation(odd, { kind: "payment", principal: 0, interest: .5, date: "2028-02-15" });
    expect(loanNextPaymentDate(paid, "2028-02-15")).toBe("2028-02-29");
  });

  it("preserves the existing default monthly schedule for legacy loans", () => {
    const legacy = { ...loan, paymentFrequency: undefined, interestScheduleStart: undefined, entries: [] };
    expect(loanNextPaymentDate(legacy, "2026-11-20")).toBe("2026-12-01");
  });
});
