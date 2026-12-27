import { describe, expect, it } from "vitest";
import { initialLoans } from "./loan-demo-data";
import { applyDemoOperation } from "./loan-demo-math";
import { editBankBalance, linkedLoanExpenses, type Bank } from "./funds-demo-links";

describe("Funds / Money Lent linked demo records", () => {
  const alex = initialLoans[0];
  it("projects only From Balance loans and never double-counts separate snapshots", () => {
    const rows = linkedLoanExpenses(initialLoans);
    expect(rows.map(r => r.loanId)).toEqual([1, 4]);
    expect(rows.map(r => r.amount)).toEqual([21000, 24000]);
    expect(new Set(rows.map(r => r.id)).size).toBe(rows.length);
  });
  it("updates linked outstanding for principal and additional advances, never for interest", () => {
    const interestOnly = applyDemoOperation(alex, {kind: "payment", principal: 0, interest: 420, date: "2026-11-01"});
    expect(linkedLoanExpenses([interestOnly])[0].amount).toBe(21000);
    const paid = applyDemoOperation(interestOnly, {kind: "payment", principal: 21000, interest: 0, date: "2026-11-02"});
    expect(linkedLoanExpenses([paid])[0].amount).toBe(0);
    expect(linkedLoanExpenses([paid])[0].deductions?.[0].amount).toBe(21000);
    const advanced = applyDemoOperation(alex, {kind: "advance", amount: 5000, date: "2026-11-03"});
    expect(linkedLoanExpenses([advanced])[0].amount).toBe(26000);
  });
  it("mirrors completed, archived and trashed statuses and follows From Balance toggling", () => {
    expect(linkedLoanExpenses([{...alex, status: "completed", balance: 0}])[0].status).toBe("completed");
    expect(linkedLoanExpenses([{...alex, status: "archived"}])[0].status).toBe("archived");
    expect(linkedLoanExpenses([{...alex, status: "trashed"}])[0].status).toBe("trashed");
    expect(linkedLoanExpenses([{...alex, fromBalance: false}])).toEqual([]);
  });
});
describe("Bank balance edit history", () => {
  const bank: Bank = { id: 1, name: "BPI Savings", amount: 1000, history: [] };
  it("stores old and new amounts, names, and dated edits, newest first", () => {
    const first = editBankBalance(bank, { name: "BPI Savings", amount: 900 }, "2026-11-01T05:00:00.000Z");
    const second = editBankBalance(first, { name: "BPI Main", amount: 1200 }, "2026-11-01T05:05:00.000Z");
    expect(second.history).toHaveLength(2);
    expect(second.history[0]).toMatchObject({ previousName: "BPI Savings", name: "BPI Main", previousAmount: 900, amount: 1200 });
    expect(second.history[1]).toMatchObject({ previousAmount: 1000, amount: 900 });
    expect(editBankBalance(second, { name: "BPI Main", amount: 1200 }, "2026-11-01T05:06:00.000Z")).toBe(second);
  });
});
