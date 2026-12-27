import { describe, it, expect } from "vitest";
import { balanceAfterTransactionDeletion, consolidationAmounts } from "./v2-loan-parity";

describe("Loan correction parity", () => {
  const loan = { principal: 1000, remainingBalance: 700 };
  it("reverses principal repayments", () =>
    expect(balanceAfterTransactionDeletion(loan, { type: "principal_payment", amount: 200 }))
      .toEqual({ principal: 1000, remainingBalance: 900 }));
  it("interest deletions never affect principal", () =>
    expect(balanceAfterTransactionDeletion(loan, { type: "interest_payment", amount: 50 }))
      .toEqual(loan));
  it("reverses unconsumed additional principal", () =>
    expect(balanceAfterTransactionDeletion(loan, { type: "additional_principal", amount: 100 }))
      .toEqual({ principal: 900, remainingBalance: 600 }));
  it("refuses to reverse consumed principal advances", () =>
    expect(() => balanceAfterTransactionDeletion(
      { principal: 1000, remainingBalance: 10 }, { type: "additional_principal", amount: 100 },
    )).toThrow("repayments have consumed"));
  it("refuses unknown / zero amount transactions", () => {
    expect(() => balanceAfterTransactionDeletion(loan, { type: "other", amount: 10 })).toThrow();
    expect(() => balanceAfterTransactionDeletion(loan, { type: "principal_payment", amount: 0 })).toThrow();
  });
});

describe("Loan consolidation parity", () => {
  const loans = [
    { id: 1, loanType: "to_others", status: "active", principal: 1000, remainingBalance: 700, fromBalance: true },
    { id: 2, loanType: "to_others", status: "active", principal: 500, remainingBalance: 300, fromBalance: false },
  ];
  it("keeps a mixed Funds portion separate", () =>
    expect(consolidationAmounts(loans)).toEqual({
      principal: 1500, remainingBalance: 1000, fromPrincipal: 1000,
      fromRemaining: 700, fromBalance: true, loanType: "to_others",
    }));
  it("requires compatible active loans", () => {
    expect(() => consolidationAmounts([{ ...loans[0] }, { ...loans[1], loanType: "to_self" }])).toThrow();
    expect(() => consolidationAmounts([{ ...loans[0] }, { ...loans[1], status: "archived" }])).toThrow();
  });
  it("rejects one or duplicate loan IDs", () => {
    expect(() => consolidationAmounts(loans.slice(0, 1))).toThrow();
    expect(() => consolidationAmounts([loans[0], { ...loans[1], id: loans[0].id }])).toThrow();
  });
});
