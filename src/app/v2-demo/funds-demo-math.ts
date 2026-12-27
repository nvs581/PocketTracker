// Pure financial helpers for the disposable Funds V2 demo.
export type DemoFundEntry = { id: number; amount: number; year: number; month: number; heldAt: string };
export type DemoFundWithdrawal = { id: number; amount: number; date: string; heldAt: string; note: string };
export type DemoFund = {
  id: number; name: string; code: string; color: string; goal: number; perMonth: number;
  accounts: { name: string; rate: string }[];
  entries: DemoFundEntry[]; withdrawals: DemoFundWithdrawal[];
};
export const toCents = (amount: number) => Math.round(amount * 100);
export const moneyRound = (amount: number) => toCents(amount) / 100;
export const sumMoney = (values: number[]) => values.reduce((total, amount) => total + toCents(amount), 0) / 100;
export const deposits = (fund: DemoFund) => sumMoney(fund.entries.map(entry => entry.amount));
export const withdrawals = (fund: DemoFund) => sumMoney(fund.withdrawals.map(entry => entry.amount));
export const netHoldings = (fund: DemoFund) => moneyRound(deposits(fund) - withdrawals(fund));
export const heldAtBalance = (fund: DemoFund, name: string) =>
  moneyRound(sumMoney(fund.entries.filter(e => e.heldAt === name).map(e => e.amount)) -
  sumMoney(fund.withdrawals.filter(w => w.heldAt === name).map(w => w.amount)));
export const monthDeposits = (fund: DemoFund, year: number, month: number) =>
  sumMoney(fund.entries.filter(e => e.year === year && e.month === month).map(e => e.amount));
export function withdrawalError(fund: DemoFund, account: string, amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "Enter a withdrawal greater than zero.";
  if (!fund.accounts.some(a => a.name === account)) return "Choose an existing held-at account.";
  if (toCents(amount) > toCents(heldAtBalance(fund, account))) return "Withdrawal exceeds that account's available balance.";
  return "";
}
export function fundsSummary(funds: DemoFund[]) {
  return {
    goals: sumMoney(funds.map(f => f.goal)),
    deposited: sumMoney(funds.map(deposits)),
    held: sumMoney(funds.map(netHoldings)),
  };
}
