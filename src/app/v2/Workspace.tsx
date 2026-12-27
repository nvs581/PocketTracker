import { verifySession } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { isV2Production } from "@/lib/v2-staging-config";
import BuTAV2Demo from "@/app/v2-demo/page";
import type { V2StagingOverview } from "@/app/v2-demo/StagingOverview";

export default async function V2Workspace() {
  const { userId } = await verifySession();
  const current = new Date();
  const monthStart = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 11, 1));
  const monthKey = (date: Date) => date.toISOString().slice(0, 7);
  const [balances, salaries, expenses, loans, loanCount, propertyCount, funds, recent, salaryEvents, expenseEvents, allowanceEvents] =
    await Promise.all([
      prisma.bankBalance.aggregate({ where: { userId }, _sum: { amount: true } }),
      prisma.salaryRecord.aggregate({
        where: { userId, status: "active" }, _sum: { amount: true },
      }),
      prisma.expense.aggregate({
        where: { userId, status: "active" }, _sum: { amount: true },
      }),
      prisma.loan.aggregate({
        where: { userId, status: "active" }, _sum: { remainingBalance: true },
      }),
      prisma.loan.count({ where: { userId, status: "active" } }),
      prisma.property.count({ where: { userId, status: "active" } }),
      prisma.savingsFund.findMany({
        where: { userId },
        orderBy: { order: "asc" },
        select: {
          id: true, name: true, goal: true,
          entries: { select: { amount: true } },
          withdrawals: { select: { amount: true } },
        },
      }),
      prisma.expense.findMany({
        where: { userId, status: "active", source: "manual" },
        orderBy: { date: "desc" },
        take: 5,
        select: { id: true, name: true, date: true, amount: true },
      }),
      prisma.salaryRecord.findMany({
        where: { userId, status: "active", dateReceived: { gte: monthStart } },
        select: { id: true, amount: true, dateReceived: true, salaryType: true },
      }),
      prisma.expense.findMany({
        where: { userId, status: "active", source: "manual", date: { gte: monthStart } },
        select: { id: true, name: true, amount: true, date: true },
      }),
      prisma.allowanceExpense.findMany({
        where: { userId, date: { gte: monthStart } },
        select: { id: true, name: true, amount: true, date: true },
      }),
    ]);

  const months = Array.from({ length: 12 }, (_, index) => ({
    month: monthKey(new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 11 + index, 1))),
    income: 0,
    expenses: 0,
  }));
  const monthMap = new Map(months.map((m) => [m.month, m]));
  for (const record of salaryEvents) {
    const target = monthMap.get(monthKey(record.dateReceived));
    if (target) target.income += record.amount;
  }
  for (const record of [...expenseEvents, ...allowanceEvents]) {
    const target = monthMap.get(monthKey(record.date));
    if (target) target.expenses += record.amount;
  }
  const activity = [
    ...salaryEvents.map((r) => ({
      id: "salary-" + r.id, name: r.salaryType === "freelance" ? "Freelance income" : "Salary received",
      detail: "Salary · " + r.dateReceived.toISOString().slice(0, 10),
      date: r.dateReceived, amount: r.amount,
      sign: "+" as const, letter: "S", tone: "mint",
    })),
    ...recent.map((r) => ({
      id: "funds-" + r.id, name: r.name, detail: "Funds · " + r.date.toISOString().slice(0, 10),
      date: r.date, amount: r.amount,
      sign: "−" as const, letter: "F", tone: "peach",
    })),
    ...allowanceEvents.map((r) => ({
      id: "allowance-" + r.id, name: r.name, detail: "Allowance · " + r.date.toISOString().slice(0, 10),
      date: r.date, amount: r.amount,
      sign: "−" as const, letter: "A", tone: "lilac",
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 5).map(({ date: _date, ...row }) => row);

  const overview: V2StagingOverview = {
    bankTotal: balances._sum.amount ?? 0,
    salaryTotal: salaries._sum.amount ?? 0,
    expenseTotal: expenses._sum.amount ?? 0,
    outstandingTotal: loans._sum.remainingBalance ?? 0,
    activeLoans: loanCount,
    activeProperties: propertyCount,
    months,
    funds: funds.map((f) => {
      const deposited = f.entries.reduce((sum, e) => sum + e.amount, 0);
      return {
        id: f.id, name: f.name, goal: f.goal, deposited,
        held: deposited - f.withdrawals.reduce((sum, w) => sum + w.amount, 0),
      };
    }),
    activity,
  };

  // The root /v2 and preview /v2/staging routes gate environment separately.
  // Session authorization runs before private data reaches the client.
  return <BuTAV2Demo staging production={isV2Production()} overview={overview} />;
}
