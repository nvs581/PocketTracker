import type { Loan, LoanStatus } from "./loan-demo-math";
import { roundMoney } from "./loan-demo-math";

export type ExpenseStatus = LoanStatus;
export type Expense = {
  id: number;
  loanId?: number;
  name: string;
  amount: number;
  date: string;
  status: ExpenseStatus;
  source: "manual" | "loan";
  principal?: number;
  deductions?: { date: string; amount: number }[];
};

export type BankEdit = {
  at: string;
  previousName: string;
  name: string;
  previousAmount: number;
  amount: number;
};
export type Bank = { id: number; name: string; amount: number; history: BankEdit[] };
export const initialBanks: Bank[] = [
  { id: 1, name: "BPI Savings", amount: 36840.75, history: [] },
  { id: 2, name: "GCash", amount: 7920.2, history: [] },
  { id: 3, name: "Cash on hand", amount: 4500, history: [] },
];

export function linkedLoanExpenses(loans: readonly Loan[]): Expense[] {
  return loans.filter(loan => loan.fromBalance).map(loan => ({
    id: -loan.id, // Negative IDs cannot collide with manual Funds expenses.
    loanId: loan.id,
    name: loan.name + " · Loan from balance",
    amount: roundMoney(loan.balance),
    principal: roundMoney(loan.principal),
    date: loan.issued,
    status: loan.status,
    source: "loan" as const,
    deductions: loan.entries.filter(entry => entry.type === "principal_payment").map(({ date, amount }) => ({ date, amount })),
  }));
}

export function editBankBalance(bank: Bank, changes: Pick<Bank, "name" | "amount">, at: string): Bank {
  const name = changes.name.trim(), amount = roundMoney(changes.amount);
  if (!name || !Number.isFinite(amount)) throw new Error("Enter a valid bank balance.");
  if (name === bank.name && amount === bank.amount) return bank;
  if (Number.isNaN(new Date(at).getTime())) throw new Error("Invalid edit date.");
  return {
    ...bank, name, amount,
    history: [{
      at, previousName: bank.name, name,
      previousAmount: bank.amount, amount,
    }, ...bank.history],
  };
}
