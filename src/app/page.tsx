import { getSessionPayload } from "@/lib/session";
import { isGoogleAuthConfigured } from "@/lib/better-auth";
import { prisma, isDatabaseConfigured } from "@/lib/prisma";
import { buildEmptyGuestData } from "@/lib/local-store";
import V3App from "@/app/v3/V3App";
import type { V3Activity, V3Data } from "@/app/v3/types";

export const dynamic = "force-dynamic";

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default async function HomePage() {
  const googleAuthEnabled = isGoogleAuthConfigured();
  const session = await getSessionPayload();

  if (!session || !isDatabaseConfigured()) {
    return <V3App data={buildEmptyGuestData(googleAuthEnabled)} />;
  }

  const { userId, email } = session;
  const now = new Date();
  const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const twelveMonthsAgo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const monthKey = (d: Date) => d.toISOString().slice(0, 7);

  const [
    banks,
    funds,
    expenses,
    salaries,
    allowance,
    activeLoansAgg,
    activeLoansCount,
    activePropertiesCount,
  ] = await Promise.all([
    prisma.bankBalance.findMany({ where: { userId }, select: { amount: true } }),
    prisma.savingsFund.findMany({
      where: { userId },
      orderBy: { order: "asc" },
      include: {
        entries: { select: { amount: true } },
        withdrawals: { select: { amount: true } },
      },
    }),
    prisma.expense.findMany({
      where: { userId, status: "active", source: "manual", date: { gte: twelveMonthsAgo } },
      orderBy: { date: "desc" },
      select: { id: true, name: true, amount: true, date: true },
    }),
    prisma.salaryRecord.findMany({
      where: { userId, status: "active", dateReceived: { gte: twelveMonthsAgo } },
      orderBy: { dateReceived: "desc" },
      select: { id: true, amount: true, dateReceived: true, salaryType: true },
    }),
    prisma.allowanceExpense.findMany({
      where: { userId, date: { gte: twelveMonthsAgo } },
      orderBy: { date: "desc" },
      select: { id: true, name: true, amount: true, date: true },
    }),
    prisma.loan.aggregate({
      where: { userId, status: "active" },
      _sum: { remainingBalance: true },
    }),
    prisma.loan.count({ where: { userId, status: "active" } }),
    prisma.property.count({ where: { userId, status: "active" } }),
  ]);

  const bankTotal = banks.reduce((sum, b) => sum + b.amount, 0);
  const mappedFunds = funds.map((f) => {
    const deposited = f.entries.reduce((s, e) => s + e.amount, 0);
    const withdrawn = f.withdrawals.reduce((s, w) => s + w.amount, 0);
    return {
      id: f.id,
      name: f.name,
      code: f.code,
      color: f.color,
      goal: f.goal,
      perMonth: f.perMonth,
      held: deposited - withdrawn,
    };
  });
  const fundsTotal = mappedFunds.reduce((sum, f) => sum + f.held, 0);
  const outstandingLent = activeLoansAgg._sum.remainingBalance ?? 0;

  const monthlySalary = salaries
    .filter((s) => s.dateReceived >= currentMonthStart)
    .reduce((sum, s) => sum + s.amount, 0);

  const monthlyExpenses =
    expenses
      .filter((e) => e.date >= currentMonthStart)
      .reduce((sum, e) => sum + e.amount, 0) +
    allowance
      .filter((a) => a.date >= currentMonthStart)
      .reduce((sum, a) => sum + a.amount, 0);

  const months = Array.from({ length: 12 }, (_, idx) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + idx, 1));
    return {
      month: monthKey(d),
      label: SHORT_MONTHS[d.getUTCMonth()],
      income: 0,
      expenses: 0,
    };
  });
  const monthMap = new Map(months.map((m) => [m.month, m]));
  for (const s of salaries) {
    const slot = monthMap.get(monthKey(s.dateReceived));
    if (slot) slot.income += s.amount;
  }
  for (const e of [...expenses, ...allowance]) {
    const slot = monthMap.get(monthKey(e.date));
    if (slot) slot.expenses += e.amount;
  }

  const activity: (V3Activity & { ts: number })[] = [
    ...salaries.slice(0, 6).map((s) => ({
      id: `sal-${s.id}`,
      title: s.salaryType === "freelance" ? "Freelance Income" : "Salary Received",
      subtitle: `Salary · ${s.dateReceived.toISOString().slice(0, 10)}`,
      amount: s.amount,
      sign: "+" as const,
      category: "salary" as const,
      ts: s.dateReceived.getTime(),
    })),
    ...expenses.slice(0, 6).map((e) => ({
      id: `exp-${e.id}`,
      title: e.name,
      subtitle: `Expense · ${e.date.toISOString().slice(0, 10)}`,
      amount: e.amount,
      sign: "-" as const,
      category: "funds" as const,
      ts: e.date.getTime(),
    })),
    ...allowance.slice(0, 6).map((a) => ({
      id: `all-${a.id}`,
      title: a.name,
      subtitle: `Allowance · ${a.date.toISOString().slice(0, 10)}`,
      amount: a.amount,
      sign: "-" as const,
      category: "allowance" as const,
      ts: a.date.getTime(),
    })),
  ]
    .sort((a, b) => b.ts - a.ts)
    .slice(0, 8);

  const data: V3Data = {
    mode: "cloud",
    googleAuthEnabled,
    userEmail: email,
    totals: {
      bankTotal,
      fundsTotal,
      outstandingLent,
      monthlySalary,
      monthlyExpenses,
      activeLoansCount,
      activePropertiesCount,
      bankCount: banks.length,
    },
    months,
    funds: mappedFunds,
    activity: activity.map(({ ts: _ts, ...rest }) => rest),
  };

  return <V3App data={data} />;
}
