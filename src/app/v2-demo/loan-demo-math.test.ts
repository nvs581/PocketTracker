import { describe, expect, it } from "vitest";
import { applyDemoOperation, estimatedMonthlyInterest, nextMonthlyPaymentDate, type Loan } from "./loan-demo-math";

const original: Loan = {
  id: 1,
  name: "Demo Borrower",
  type: "to_others",
  status: "active",
  initialPrincipal: 10000,
  principal: 10000,
  balance: 8000,
  interestRate: 2,
  interestEarned: 500,
  fromBalance: true,
  issued: "2026-09-01",
  entries: [],
};

const date = "2026-11-01";

describe("BuTA V2 Money Lent demo transaction rules", () => {
  it("estimates the next monthly interest on outstanding principal, not original principal", () => {
    expect(estimatedMonthlyInterest(original)).toBe(160);
    expect(estimatedMonthlyInterest({ balance: 21000, interestRate: 2 })).toBe(420);
    expect(estimatedMonthlyInterest({ balance: 0, interestRate: 2 })).toBe(0);
  });

  it("reduces estimated monthly interest after principal or combined repayments", () => {
    const principalOnly = applyDemoOperation(original, { kind: "payment", principal: 3000, interest: 0, date });
    const combined = applyDemoOperation(original, { kind: "payment", principal: 3000, interest: 200, date });
    expect(estimatedMonthlyInterest(principalOnly)).toBe(100);
    expect(estimatedMonthlyInterest(combined)).toBe(100);
  });

  it("leaves estimated interest unchanged for interest-only payment, and raises it for advances", () => {
    const interestOnly = applyDemoOperation(original, { kind: "payment", principal: 0, interest: 200, date });
    const additional = applyDemoOperation(original, { kind: "advance", amount: 2000, date });
    expect(estimatedMonthlyInterest(interestOnly)).toBe(160);
    expect(estimatedMonthlyInterest(additional)).toBe(200);
  });

  it("principal repayments reduce only outstanding balance", () => {
    const loan = applyDemoOperation(original, { kind: "payment", principal: 1500, interest: 0, date });
    expect(loan.balance).toBe(6500);
    expect(loan.principal).toBe(10000);
    expect(loan.interestEarned).toBe(500);
    expect(loan.entries).toEqual([{ type: "principal_payment", date, amount: 1500, notes: undefined }]);
  });

  it("interest-only payments never reduce principal or balance", () => {
    const loan = applyDemoOperation(original, { kind: "payment", principal: 0, interest: 400, date });
    expect(loan.balance).toBe(8000);
    expect(loan.principal).toBe(10000);
    expect(loan.interestEarned).toBe(900);
    expect(loan.entries).toHaveLength(1);
    expect(loan.entries[0].type).toBe("interest_payment");
  });

  it("combined payments split into separate principal and interest transactions", () => {
    const loan = applyDemoOperation(original, { kind: "payment", principal: 2000, interest: 350, date, notes: "Monthly installment" });
    expect(loan.balance).toBe(6000);
    expect(loan.interestEarned).toBe(850);
    expect(loan.entries.map(e => [e.type, e.amount])).toEqual([
      ["principal_payment", 2000],
      ["interest_payment", 350],
    ]);
    expect(loan.entries[0].notes).toBe("Monthly installment");
  });

  it("additional principal increases both cumulative principal and remaining balance", () => {
    const loan = applyDemoOperation(original, { kind: "advance", amount: 2500, date });
    expect(loan.initialPrincipal).toBe(10000);
    expect(loan.principal).toBe(12500);
    expect(loan.balance).toBe(10500);
    expect(loan.interestEarned).toBe(500);
    expect(loan.entries[0].type).toBe("additional_principal");
    expect(loan.fromBalance).toBe(true);
  });

  it("requires a separate completion action even if principal reaches zero", () => {
    const loan = applyDemoOperation(original, { kind: "payment", principal: 8000, interest: 0, date });
    expect(loan.balance).toBe(0);
    expect(loan.status).toBe("active");
  });

  it("prevents overpayment, invalid cents, zero transactions, and invalid dates", () => {
    expect(() => applyDemoOperation(original, { kind: "payment", principal: 8000.01, interest: 0, date })).toThrow();
    expect(() => applyDemoOperation(original, { kind: "payment", principal: 0, interest: 0, date })).toThrow();
    expect(() => applyDemoOperation(original, { kind: "payment", principal: 1.001, interest: 0, date })).toThrow();
    expect(() => applyDemoOperation(original, { kind: "advance", amount: -1, date })).toThrow();
    expect(() => applyDemoOperation(original, { kind: "payment", principal: 100, interest: 0, date: "2026-02-30" })).toThrow();
  });

  it("does not mutate the original loan", () => {
    const loan = applyDemoOperation(original, { kind: "payment", principal: 1000, interest: 100, date });
    expect(original.balance).toBe(8000);
    expect(original.entries).toHaveLength(0);
    expect(loan).not.toBe(original);
  });
});

describe("V2 automatic next-payment dates", () => {
  it("shows December 1 immediately for a loan issued November 1", () => {
    expect(nextMonthlyPaymentDate("2026-11-01")).toBe("2026-12-01");
  });
  it("advances one calendar month after a recorded principal or interest payment", () => {
    expect(nextMonthlyPaymentDate("2026-11-01", [
      { date: "2026-12-01", type: "principal_payment" },
    ])).toBe("2027-01-01");
    expect(nextMonthlyPaymentDate("2026-11-01", [
      { date: "2026-12-01", type: "interest_payment" },
    ])).toBe("2027-01-01");
  });
  it("does not advance the due date for additional principal", () => {
    expect(nextMonthlyPaymentDate("2026-11-01", [
      { date: "2026-11-20", type: "additional_principal" },
    ])).toBe("2026-12-01");
  });
  it("clamps end-of-month dates rather than skipping February", () => {
    expect(nextMonthlyPaymentDate("2026-01-31")).toBe("2026-02-28");
    expect(nextMonthlyPaymentDate("2028-01-31")).toBe("2028-02-29");
  });
  it("rejects invalid issue dates", () => {
    expect(() => nextMonthlyPaymentDate("2026-02-30")).toThrow("Invalid loan date");
  });
});
