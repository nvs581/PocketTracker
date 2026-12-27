import { describe, expect, it } from "vitest";
import { deposits, fundsSummary, heldAtBalance, moneyRound, monthDeposits, netHoldings, withdrawalError, type DemoFund } from "./funds-demo-math";

const fund: DemoFund = {
  id: 1, name: "Emergency", code: "EMRG", color: "#f97316", goal: 10000, perMonth: 500,
  accounts: [{ name: "Bank A", rate: "2.5" }, { name: "Wallet", rate: "" }],
  entries: [
    { id: 1, year: 2026, month: 11, heldAt: "Bank A", amount: 1000.10 },
    { id: 2, year: 2026, month: 11, heldAt: "Bank A", amount: 200.20 },
    { id: 3, year: 2025, month: 12, heldAt: "Wallet", amount: 50 },
  ],
  withdrawals: [{ id: 1, heldAt: "Bank A", amount: 400.10, date: "2026-11-01", note: "" }],
};

describe("Funds V2 demo financial logic", () => {
  it("sums centavo-safe deposits separately from held-at withdrawals", () => {
    expect(moneyRound(0.1 + 0.2)).toBe(0.3);
    expect(deposits(fund)).toBe(1250.3);
    expect(netHoldings(fund)).toBe(850.2);
    expect(heldAtBalance(fund, "Bank A")).toBe(800.2);
    expect(heldAtBalance(fund, "Wallet")).toBe(50);
  });
  it("filters deposits by year and month", () => {
    expect(monthDeposits(fund, 2026, 11)).toBe(1200.3);
    expect(monthDeposits(fund, 2026, 12)).toBe(0);
    expect(monthDeposits(fund, 2025, 12)).toBe(50);
  });
  it("rejects overdrafts, nonexistent accounts and nonpositive amounts", () => {
    expect(withdrawalError(fund, "Bank A", 800.21)).toMatch(/exceeds/);
    expect(withdrawalError(fund, "Unknown", 10)).toMatch(/existing/);
    expect(withdrawalError(fund, "Bank A", 0)).toMatch(/greater/);
    expect(withdrawalError(fund, "Bank A", 800.2)).toBe("");
  });
  it("keeps deposits, holdings, and goal totals distinct", () => {
    expect(fundsSummary([fund])).toEqual({goals:10000, deposited:1250.3, held:850.2});
  });
});
