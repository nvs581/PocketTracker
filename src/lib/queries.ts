import { prisma } from "./prisma";

function monthsEqual(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function addMonths(date: Date, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

export type DueStatus = "this-month" | "next-month" | "later" | null;

export async function getDashboardStats(userId: number) {
  const activeLoans = await prisma.loan.findMany({ where: { userId, status: "active" } });

  const totalActiveLoans = activeLoans.length;
  const totalPrincipal = activeLoans.reduce((sum, l) => sum + l.principal, 0);
  const totalPrincipalWithInterest = activeLoans
    .filter((l) => l.interestRate > 0)
    .reduce((sum, l) => sum + l.principal, 0);
  const totalRemainingBalance = activeLoans.reduce((sum, l) => sum + l.remainingBalance, 0);

  const activeLoanIds = activeLoans.map((l) => l.id);

  const interestPaymentsActive = activeLoanIds.length
    ? await prisma.transaction.findMany({
        where: { loanId: { in: activeLoanIds }, type: "interest_payment" },
      })
    : [];
  const totalInterestActive = interestPaymentsActive.reduce((sum, t) => sum + t.amount, 0);

  const nonTrashedLoans = await prisma.loan.findMany({
    where: { userId, status: { not: "trashed" } },
  });
  const nonTrashedLoanIds = nonTrashedLoans.map((l) => l.id);
  const interestPaymentsAll = nonTrashedLoanIds.length
    ? await prisma.transaction.findMany({
        where: { loanId: { in: nonTrashedLoanIds }, type: "interest_payment" },
      })
    : [];
  const totalInterestAll = interestPaymentsAll.reduce((sum, t) => sum + t.amount, 0);

  const interestByLoan = new Map<number, number>();
  for (const t of interestPaymentsActive) {
    interestByLoan.set(t.loanId, (interestByLoan.get(t.loanId) ?? 0) + t.amount);
  }

  const allActiveTxns = activeLoanIds.length
    ? await prisma.transaction.findMany({
        where: { loanId: { in: activeLoanIds } },
        orderBy: { transactionDate: "desc" },
      })
    : [];

  const lastTxnMap = new Map<number, (typeof allActiveTxns)[number]>();
  for (const t of allActiveTxns) {
    if (t.type === "additional_principal") continue;
    if (!lastTxnMap.has(t.loanId)) lastTxnMap.set(t.loanId, t);
  }

  const now = new Date();
  const nextMonthDate = addMonths(now, 1);

  let dueThisMonth = 0;
  let dueNextMonth = 0;

  const activeLoansDetail = activeLoans.map((loan) => {
    const lastTxn = lastTxnMap.get(loan.id);
    const baseDate = lastTxn ? lastTxn.transactionDate : loan.createdAt;

    const firstInterestPay = allActiveTxns.find(
      (t) => t.loanId === loan.id && t.type === "interest_payment"
    );
    const isAdvance = firstInterestPay
      ? monthsEqual(firstInterestPay.transactionDate, loan.createdAt)
      : false;

    const nextPayDate = addMonths(baseDate, isAdvance ? 2 : 1);
    const monthlyInterest = loan.remainingBalance * (loan.interestRate / 100);

    let dueStatus: DueStatus = null;
    if (loan.interestRate > 0) {
      if (monthsEqual(nextPayDate, now)) {
        dueStatus = "this-month";
        dueThisMonth++;
      } else if (monthsEqual(nextPayDate, nextMonthDate)) {
        dueStatus = "next-month";
        dueNextMonth++;
      } else {
        dueStatus = "later";
      }
    }

    return {
      id: loan.id,
      name: loan.name,
      middleman: loan.middleman,
      principal: loan.principal,
      remainingBalance: loan.remainingBalance,
      interestRate: loan.interestRate,
      monthlyInterest,
      createdAt: loan.createdAt,
      fromBalance: loan.fromBalance,
      loanType: loan.loanType,
      interestEarned: interestByLoan.get(loan.id) ?? 0,
      lastPayment: lastTxn
        ? { type: lastTxn.type, amount: lastTxn.amount, date: lastTxn.transactionDate }
        : null,
      nextPayment: { amount: monthlyInterest, date: nextPayDate },
      dueStatus,
      isAdvance,
    };
  });

  return {
    totalActiveLoans,
    totalPrincipal,
    totalPrincipalWithInterest,
    totalRemainingBalance,
    dueThisMonth,
    dueNextMonth,
    totalInterestActive,
    totalInterestAll,
    activeLoansDetail,
  };
}

export type ActiveLoanDetail = Awaited<ReturnType<typeof getDashboardStats>>["activeLoansDetail"][number];

export async function getArchivedLoans(userId: number) {
  return prisma.loan.findMany({
    where: { userId, status: { in: ["archived", "completed"] } },
    orderBy: { updatedAt: "desc" },
    include: {
      transactions: { where: { type: "interest_payment" } },
    },
  });
}

export type ArchivedLoan = Awaited<ReturnType<typeof getArchivedLoans>>[number];

export async function getTrashedLoans(userId: number) {
  return prisma.loan.findMany({
    where: { userId, status: "trashed" },
    orderBy: { updatedAt: "desc" },
  });
}

export type TrashedLoan = Awaited<ReturnType<typeof getTrashedLoans>>[number];

export async function getLoanDetail(id: number, userId: number) {
  const loan = await prisma.loan.findFirst({
    where: { id, userId },
    include: { transactions: { orderBy: { transactionDate: "desc" } } },
  });
  if (!loan) return null;

  const monthlyInterest = loan.remainingBalance * (loan.interestRate / 100);
  const principalPaid = loan.transactions
    .filter((t) => t.type === "principal_payment")
    .reduce((sum, t) => sum + t.amount, 0);
  const interestCollected = loan.transactions
    .filter((t) => t.type === "interest_payment")
    .reduce((sum, t) => sum + t.amount, 0);

  const marker = loan.transactions.find((t) => t.notes?.startsWith("__consolidation__"));
  let consolidationBreakdown: { fromBalance: number; outsideFunds: number } | null = null;
  let canUnconsolidate = false;
  if (marker?.notes) {
    try {
      const payload = JSON.parse(marker.notes.replace("__consolidation__", "")) as {
        txs: Record<string, number[]>;
        fromPrincipal: number;
        fromRemaining: number;
      };
      consolidationBreakdown = {
        fromBalance: payload.fromRemaining,
        outsideFunds: loan.remainingBalance - payload.fromRemaining,
      };
      const mappedTxIds = new Set(Object.values(payload.txs).flat());
      const extraTxns = loan.transactions.filter(
        (t) => t.id !== marker.id && !mappedTxIds.has(t.id)
      );
      canUnconsolidate = extraTxns.length === 0;
    } catch {
      consolidationBreakdown = null;
    }
  }

  const visibleTransactions = loan.transactions.filter((t) => t.id !== marker?.id);

  return {
    loan,
    monthlyInterest,
    principalPaid,
    interestCollected,
    consolidationBreakdown,
    canUnconsolidate,
    isConsolidated: Boolean(marker),
    visibleTransactions,
  };
}

// ---------- Funds: Expenses ----------

export async function getActiveExpenses(userId: number) {
  return prisma.expense.findMany({ where: { userId, status: "active" }, orderBy: { date: "desc" } });
}

export type ExpenseRow = Awaited<ReturnType<typeof getActiveExpenses>>[number];

export async function getArchivedExpenses(userId: number) {
  return prisma.expense.findMany({
    where: { userId, status: "archived" },
    orderBy: { updatedAt: "desc" },
  });
}

export async function getTrashedExpenses(userId: number) {
  return prisma.expense.findMany({
    where: { userId, status: "trashed" },
    orderBy: { updatedAt: "desc" },
  });
}

// ---------- Funds: Bank balances ----------

export async function getBankBalances(userId: number) {
  return prisma.bankBalance.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}

// ---------- Funds: Savings funds ----------

export async function getSavingsFunds(userId: number) {
  return prisma.savingsFund.findMany({
    where: { userId },
    orderBy: { order: "asc" },
    include: {
      heldAt: true,
      entries: true,
      withdrawals: { orderBy: { date: "desc" } },
    },
  });
}

export type SavingsFundWithRelations = Awaited<ReturnType<typeof getSavingsFunds>>[number];

// ---------- Salary: records & allocations ----------

export async function getActiveSalaryRecords(userId: number) {
  return prisma.salaryRecord.findMany({
    where: { userId, status: "active" },
    orderBy: { month: "desc" },
    include: { allocations: { orderBy: { date: "desc" } } },
  });
}

export type SalaryRecordWithAllocations = Awaited<ReturnType<typeof getActiveSalaryRecords>>[number];

export async function getArchivedSalaryRecords(userId: number) {
  return prisma.salaryRecord.findMany({
    where: { userId, status: "archived" },
    orderBy: { month: "desc" },
  });
}

export type ArchivedSalaryRecord = Awaited<ReturnType<typeof getArchivedSalaryRecords>>[number];

export async function getTrashedSalaryRecords(userId: number) {
  return prisma.salaryRecord.findMany({
    where: { userId, status: "trashed" },
    orderBy: { month: "desc" },
  });
}

export type TrashedSalaryRecord = Awaited<ReturnType<typeof getTrashedSalaryRecords>>[number];

// ---------- Salary: recurring defaults ----------

export async function getSubscriptionDefaults(userId: number) {
  return prisma.subscriptionDefault.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}

export async function getSavingsGoals(userId: number) {
  return prisma.savingsGoal.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}

// Global key/value store, not scoped by user — matches the old app exactly
// (see NOTES.md §4.5/§7.1: Setting has no userId column).
export async function getSalarySettings() {
  const rows = await prisma.setting.findMany();
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    freelanceSalaryType: map.get("freelance_salary_type") ?? "both",
    billsSalaryType: map.get("bills_salary_type") ?? "both",
    savingsSalaryType: map.get("savings_salary_type") ?? "both",
    freelanceSss: map.get("freelance_sss") ?? "0",
    freelancePhilhealth: map.get("freelance_philhealth") ?? "0",
    freelancePagibig: map.get("freelance_pagibig") ?? "0",
    freelanceTaxType: map.get("freelance_tax_type") ?? "8_percent",
    freelanceTaxAmount: map.get("freelance_tax_amount") ?? "0",
    freelanceTaxDeclaredSalary: map.get("freelance_tax_declared_salary") ?? "0",
    freelancePaymentMethod: map.get("freelance_payment_method") ?? "Physical",
  };
}

export async function getActiveLoansForPicker(userId: number) {
  return prisma.loan.findMany({
    where: { userId, status: "active" },
    orderBy: { name: "asc" },
    select: { id: true, name: true, remainingBalance: true },
  });
}

// ---------- Salary: Budget Tracker ----------

export async function getIncomeSources(userId: number) {
  return prisma.incomeSource.findMany({
    where: { userId },
    orderBy: { order: "asc" },
    include: { splits: true, categories: true },
  });
}

// ---------- Allowance ----------

// Combines every "Allowance"-category SalaryAllocation and every logged
// AllowanceExpense into one pool per calendar month. Grouped by
// getUTCFullYear()/getUTCMonth() (not exact Date equality) since
// SalaryRecord.month isn't guaranteed-normalized at the DB level.
export async function getAllowanceMonths(userId: number) {
  const [allocations, expenses] = await Promise.all([
    prisma.salaryAllocation.findMany({
      where: { category: "Allowance", salaryRecord: { userId, status: "active" } },
      select: { amount: true, salaryRecord: { select: { month: true } } },
    }),
    prisma.allowanceExpense.findMany({
      where: { userId },
      orderBy: { date: "desc" },
    }),
  ]);

  type Expense = (typeof expenses)[number];
  const poolByKey = new Map<string, number>();
  for (const a of allocations) {
    const d = a.salaryRecord.month;
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}`;
    poolByKey.set(key, (poolByKey.get(key) ?? 0) + a.amount);
  }

  const expensesByKey = new Map<string, Expense[]>();
  for (const e of expenses) {
    const key = `${e.year}-${e.month}`;
    const list = expensesByKey.get(key);
    if (list) list.push(e);
    else expensesByKey.set(key, [e]);
  }

  const allKeys = new Set([...poolByKey.keys(), ...expensesByKey.keys()]);
  const months = [...allKeys].map((key) => {
    const [year, month] = key.split("-").map(Number);
    const pool = poolByKey.get(key) ?? 0;
    const monthExpenses = expensesByKey.get(key) ?? [];
    const spent = monthExpenses.reduce((sum, e) => sum + e.amount, 0);
    return { year, month, pool, spent, remaining: pool - spent, expenses: monthExpenses };
  });

  months.sort((a, b) => (a.year !== b.year ? b.year - a.year : b.month - a.month));
  return months;
}

export type AllowanceMonthRow = Awaited<ReturnType<typeof getAllowanceMonths>>[number];

// ---------- Electricity ----------

async function getPropertiesByStatus(userId: number, status: string) {
  const properties = await prisma.property.findMany({
    where: { userId, status },
    orderBy: { createdAt: "asc" },
    include: {
      tenants: { select: { id: true } },
      periods: {
        where: { status: "active" },
        orderBy: { month: "desc" },
        take: 1,
        select: { month: true, totalBillCentavos: true },
      },
    },
  });

  const propertyIds = properties.map((p) => p.id);
  const unpaidLines = propertyIds.length
    ? await prisma.tenantBillLine.findMany({
        where: {
          paymentStatus: { not: "PAID" },
          billingPeriod: { propertyId: { in: propertyIds }, status: "active" },
        },
        select: { billingPeriod: { select: { propertyId: true } } },
      })
    : [];
  const unpaidCountByProperty = new Map<number, number>();
  for (const line of unpaidLines) {
    const pid = line.billingPeriod.propertyId;
    unpaidCountByProperty.set(pid, (unpaidCountByProperty.get(pid) ?? 0) + 1);
  }

  return properties.map((p) => ({
    id: p.id,
    name: p.name,
    strategy: p.strategy,
    tenantCount: p.tenants.length,
    latestPeriodMonth: p.periods[0]?.month ?? null,
    latestPeriodBillCentavos: p.periods[0]?.totalBillCentavos ?? null,
    unpaidCount: unpaidCountByProperty.get(p.id) ?? 0,
  }));
}

export async function getElectricityProperties(userId: number) {
  return getPropertiesByStatus(userId, "active");
}

export async function getArchivedProperties(userId: number) {
  return getPropertiesByStatus(userId, "archived");
}

export async function getTrashedProperties(userId: number) {
  return getPropertiesByStatus(userId, "trashed");
}

export async function getPropertyDetail(propertyId: number, userId: number) {
  return prisma.property.findFirst({
    where: { id: propertyId, userId },
    include: {
      tenants: {
        orderBy: { displayOrder: "asc" },
        include: {
          readings: {
            orderBy: { billingPeriod: { month: "desc" } },
            take: 1,
            select: { cumulativeKwh: true, billingPeriod: { select: { month: true } } },
          },
        },
      },
    },
  });
}

async function getBillingPeriodsByStatus(propertyId: number, userId: number, status: string) {
  return prisma.billingPeriod.findMany({
    where: { propertyId, status, property: { userId } },
    orderBy: { month: "desc" },
    include: { billLines: true },
  });
}

export async function getActiveBillingPeriods(propertyId: number, userId: number) {
  return getBillingPeriodsByStatus(propertyId, userId, "active");
}

export async function getArchivedBillingPeriods(propertyId: number, userId: number) {
  return getBillingPeriodsByStatus(propertyId, userId, "archived");
}

export async function getTrashedBillingPeriods(propertyId: number, userId: number) {
  return getBillingPeriodsByStatus(propertyId, userId, "trashed");
}

export async function getTenantsForPeriodEntry(propertyId: number, userId: number) {
  const property = await prisma.property.findFirst({
    where: { id: propertyId, userId },
    select: { id: true, strategy: true },
  });
  if (!property) return null;

  const tenants = await prisma.tenant.findMany({
    where: { propertyId },
    orderBy: { displayOrder: "asc" },
    include: {
      readings: {
        orderBy: { billingPeriod: { month: "desc" } },
        take: 1,
        select: { cumulativeKwh: true },
      },
    },
  });

  return {
    strategy: property.strategy,
    tenants: tenants.map((t) => ({
      id: t.id,
      name: t.name,
      isMainMeterHolder: t.isMainMeterHolder,
      previousReading: t.readings[0]?.cumulativeKwh ?? t.startingReading ?? null,
    })),
  };
}

export async function getPeriodDetail(periodId: number, propertyId: number, userId: number) {
  const period = await prisma.billingPeriod.findFirst({
    where: { id: periodId, propertyId, property: { userId } },
    include: {
      property: { select: { name: true, strategy: true } },
      billLines: { include: { tenant: { select: { name: true } } } },
    },
  });
  if (!period) return null;

  const totalMeasuredKwh = period.billLines.reduce((sum, l) => sum + l.kwhUsed, 0);
  const totalFinalCentavos = period.billLines.reduce((sum, l) => sum + l.finalBillCentavos, 0);
  const totalLossKwh = period.billLines.reduce((sum, l) => sum + l.lossShareKwh, 0);

  // Loss ₱ (SHARED_LOSS_SPLIT only): receipt total minus what a naive
  // "kWh used x rate" bill would have charged, before loss allocation.
  // Round once at the end (not per tenant first) to avoid a spurious
  // centavo of drift from independent per-line rounding.
  const rate = period.totalKwh > 0 ? period.totalBillCentavos / period.totalKwh : 0;
  const baseBillCentavosExact = period.billLines.reduce((sum, l) => sum + l.kwhUsed * rate, 0);
  const lossCentavos =
    period.property.strategy === "SHARED_LOSS_SPLIT"
      ? period.totalBillCentavos - Math.round(baseBillCentavosExact)
      : 0;

  // "kWh added" %: constant across every tenant under SHARED_LOSS_SPLIT,
  // since loss is allocated proportionally -- reduces to total loss / total
  // measured usage regardless of any one tenant's share. Not a bug.
  const lossAddPercent = totalMeasuredKwh > 0 ? totalLossKwh / totalMeasuredKwh : 0;

  return {
    property: period.property,
    period: {
      id: period.id,
      month: period.month,
      totalBillCentavos: period.totalBillCentavos,
      totalKwh: period.totalKwh,
      paymentMethod: period.paymentMethod,
      onlineProvider: period.onlineProvider,
      notes: period.notes,
      status: period.status,
    },
    lines: period.billLines.map((l) => ({
      id: l.id,
      tenantId: l.tenantId,
      tenantName: l.tenant.name,
      kwhUsed: l.kwhUsed,
      lossShareKwh: l.lossShareKwh,
      baseBillCentavos: Math.round(l.kwhUsed * rate),
      actualKwhShareKwh: l.kwhUsed + l.lossShareKwh,
      finalBillCentavos: l.finalBillCentavos,
      paymentStatus: l.paymentStatus,
      usageSharePercent: totalMeasuredKwh > 0 ? l.kwhUsed / totalMeasuredKwh : 0,
    })),
    totals: {
      totalMeasuredKwh,
      totalBaseBillCentavos: Math.round(baseBillCentavosExact),
      totalFinalCentavos,
      totalLossKwh,
      lossCentavos,
      lossAddPercent,
      // small tolerance for independent per-tenant centavo rounding
      matches: Math.abs(totalFinalCentavos - period.totalBillCentavos) <= period.billLines.length,
      allPaid: period.billLines.length > 0 && period.billLines.every((l) => l.paymentStatus === "PAID"),
    },
  };
}

export type IncomeSourceWithRelations = Awaited<ReturnType<typeof getIncomeSources>>[number];

export type ElectricityPropertyRow = Awaited<ReturnType<typeof getElectricityProperties>>[number];
export type BillingPeriodRow = Awaited<ReturnType<typeof getActiveBillingPeriods>>[number];

// Flat rows for the export feature: one row per tenant per period, across
// every non-trashed property/period (active + archived -- trashed means the
// user doesn't want it, so it's left out of the backup too).
// Lossless: includes each tenant's raw cumulative meter reading (blank for
// a MAIN_TENANT_RESIDUAL property's main-meter-holder tenant, who never has
// a MeterReading row -- that blankness is itself the signal the Import
// feature uses to infer isMainMeterHolder) so this export is a full
// backup/restore format, not just a computed-values summary.
export async function getElectricityExportRows(userId: number) {
  const properties = await prisma.property.findMany({
    where: { userId, status: { not: "trashed" } },
    orderBy: { createdAt: "asc" },
    include: {
      periods: {
        where: { status: { not: "trashed" } },
        orderBy: { month: "asc" },
        include: {
          billLines: {
            orderBy: { tenant: { displayOrder: "asc" } },
            include: { tenant: { select: { name: true } } },
          },
          readings: { select: { tenantId: true, cumulativeKwh: true } },
        },
      },
    },
  });

  return properties.flatMap((property) =>
    property.periods.flatMap((period) => {
      const readingByTenant = new Map(period.readings.map((r) => [r.tenantId, r.cumulativeKwh]));
      return period.billLines.map((line) => ({
        propertyName: property.name,
        strategy: property.strategy,
        month: period.month,
        totalBillCentavos: period.totalBillCentavos,
        totalKwh: period.totalKwh,
        paymentMethod: period.paymentMethod,
        tenantName: line.tenant.name,
        cumulativeKwh: readingByTenant.get(line.tenantId) ?? null,
        kwhUsed: line.kwhUsed,
        lossShareKwh: line.lossShareKwh,
        finalBillCentavos: line.finalBillCentavos,
        paymentStatus: line.paymentStatus,
      }));
    })
  );
}
