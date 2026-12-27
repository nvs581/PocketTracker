"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import ExcelJS from "exceljs";
import { prisma } from "./prisma";
import { randomColor } from "./color";
import { verifySession } from "./dal";
import { calculateBill, toCentavos, centavosToPhp } from "./electricity-calc";
import type { TenantUsageInput } from "./electricity-calc";

function parseAmount(value: FormDataEntryValue | null): number {
  const n = parseFloat(String(value ?? ""));
  return Number.isFinite(n) ? n : 0;
}

function parseDate(value: FormDataEntryValue | null): Date {
  const s = String(value ?? "");
  if (!s) return new Date();
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

// ---------- Loan <-> Expense sync helpers ----------
// A loan with fromBalance:true keeps a mirrored Expense (source:"loan") in
// sync with its principal/remainingBalance. The expense auto-archives when
// the balance hits 0 and reactivates if it goes back up.

async function syncLoanExpenseAmounts(loan: {
  id: number;
  userId: number;
  name: string;
  principal: number;
  remainingBalance: number;
}) {
  const existing = await prisma.expense.findFirst({ where: { loanId: loan.id } });
  const status = loan.remainingBalance > 0 ? "active" : "archived";
  if (existing) {
    await prisma.expense.update({
      where: { id: existing.id },
      data: { amount: loan.remainingBalance, principalAmount: loan.principal, status },
    });
  } else {
    await prisma.expense.create({
      data: {
        userId: loan.userId,
        name: loan.name,
        amount: loan.remainingBalance,
        principalAmount: loan.principal,
        source: "loan",
        loanId: loan.id,
        status,
      },
    });
  }
}

async function deleteLoanExpense(loanId: number) {
  await prisma.expense.deleteMany({ where: { loanId } });
}

async function cascadeLoanExpenseStatus(
  loanId: number,
  loanStatus: "active" | "completed" | "archived" | "trashed"
) {
  const expense = await prisma.expense.findFirst({ where: { loanId } });
  if (!expense) return;

  if (loanStatus === "active") {
    const loan = await prisma.loan.findUniqueOrThrow({ where: { id: loanId } });
    await prisma.expense.update({
      where: { id: expense.id },
      data: { status: loan.remainingBalance > 0 ? "active" : "archived" },
    });
  } else if (loanStatus === "trashed") {
    await prisma.expense.update({ where: { id: expense.id }, data: { status: "trashed" } });
  } else {
    await prisma.expense.update({ where: { id: expense.id }, data: { status: "archived" } });
  }
}

// ---------- Loans ----------

export async function createLoan(formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Borrower name is required.");

  const middleman = String(formData.get("middleman") ?? "").trim() || null;
  const principal = parseAmount(formData.get("principal"));
  const interestRate = parseAmount(formData.get("interestRate"));
  const fromBalance = formData.get("fromBalance") === "true";
  const loanType = formData.get("loanType") === "to_self" ? "to_self" : "to_others";
  const createdAt = parseDate(formData.get("date"));

  const loan = await prisma.loan.create({
    data: {
      userId,
      name,
      middleman,
      principal,
      remainingBalance: principal,
      interestRate,
      loanType,
      fromBalance,
      createdAt,
    },
  });

  if (fromBalance) await syncLoanExpenseAmounts(loan);

  revalidatePath("/money-lent");
  revalidatePath("/funds");
}

export async function addTransaction(loanId: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  const type = String(formData.get("type") ?? "principal_payment");
  const amount = parseAmount(formData.get("amount"));
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const transactionDate = parseDate(formData.get("date"));

  await prisma.transaction.create({
    data: { loanId, type, amount, notes, transactionDate },
  });

  let loan = await prisma.loan.findUniqueOrThrow({ where: { id: loanId } });
  if (type === "principal_payment") {
    loan = await prisma.loan.update({
      where: { id: loanId },
      data: { remainingBalance: { decrement: amount } },
    });
  }

  if (loan.fromBalance) await syncLoanExpenseAmounts(loan);

  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function addPrincipal(loanId: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  const amount = parseAmount(formData.get("amount"));
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const transactionDate = parseDate(formData.get("date"));

  await prisma.transaction.create({
    data: { loanId, type: "additional_principal", amount, notes, transactionDate },
  });

  const loan = await prisma.loan.update({
    where: { id: loanId },
    data: { principal: { increment: amount }, remainingBalance: { increment: amount } },
  });

  if (loan.fromBalance) await syncLoanExpenseAmounts(loan);

  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function deleteTransaction(transactionId: number, loanId: number) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  const txn = await prisma.transaction.findUniqueOrThrow({ where: { id: transactionId } });

  let loan = await prisma.loan.findUniqueOrThrow({ where: { id: loanId } });
  if (txn.type === "principal_payment") {
    loan = await prisma.loan.update({
      where: { id: loanId },
      data: { remainingBalance: { increment: txn.amount } },
    });
  } else if (txn.type === "additional_principal") {
    loan = await prisma.loan.update({
      where: { id: loanId },
      data: { principal: { decrement: txn.amount }, remainingBalance: { decrement: txn.amount } },
    });
  }

  await prisma.transaction.delete({ where: { id: transactionId } });

  if (loan.fromBalance) await syncLoanExpenseAmounts(loan);

  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function completeLoan(loanId: number) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  await prisma.loan.update({
    where: { id: loanId },
    data: { status: "completed", completedAt: new Date() },
  });
  await cascadeLoanExpenseStatus(loanId, "completed");
  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function restoreLoan(loanId: number) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  await prisma.loan.update({
    where: { id: loanId },
    data: { status: "active", completedAt: null },
  });
  await cascadeLoanExpenseStatus(loanId, "active");
  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function archiveLoan(loanId: number) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  await prisma.loan.update({ where: { id: loanId }, data: { status: "archived" } });
  await cascadeLoanExpenseStatus(loanId, "archived");
  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function trashLoan(loanId: number) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  await prisma.loan.update({ where: { id: loanId }, data: { status: "trashed" } });
  await cascadeLoanExpenseStatus(loanId, "trashed");
  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function permanentDeleteLoan(loanId: number) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  await deleteLoanExpense(loanId);
  await prisma.loan.delete({ where: { id: loanId } });
  revalidatePath("/money-lent");
  revalidatePath("/funds");
  redirect("/money-lent");
}

export async function toggleFromBalance(loanId: number) {
  const { userId } = await verifySession();
  const loan = await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  const next = !loan.fromBalance;
  const updated = await prisma.loan.update({ where: { id: loanId }, data: { fromBalance: next } });

  if (next) {
    await syncLoanExpenseAmounts(updated);
  } else {
    await deleteLoanExpense(loanId);
  }

  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
  revalidatePath("/funds");
}

export async function setLoanType(loanId: number, loanType: string) {
  const { userId } = await verifySession();
  await prisma.loan.findFirstOrThrow({ where: { id: loanId, userId } });

  await prisma.loan.update({ where: { id: loanId }, data: { loanType } });
  revalidatePath("/money-lent");
  revalidatePath(`/money-lent/${loanId}`);
}

// ---------- Consolidation ----------
// Marker transactions use type "additional_principal" with amount 0 so they're
// automatically excluded from "last payment" displays (which already skip that
// type) without any extra filtering logic. They're identified by a
// "__consolidation__" prefix on `notes`, which carries the JSON needed to
// reverse the consolidation later.

type ConsolidationPayload = {
  txs: Record<string, number[]>;
  fromPrincipal: number;
  fromRemaining: number;
};

export async function consolidateLoans(loanIds: number[], formData: FormData) {
  const { userId } = await verifySession();

  if (loanIds.length < 2) {
    throw new Error("Select at least 2 loans to consolidate.");
  }

  const loans = await prisma.loan.findMany({ where: { id: { in: loanIds }, userId } });
  if (loans.length !== loanIds.length) {
    throw new Error("One or more selected loans could not be found.");
  }

  const loanType = loans[0].loanType;
  if (!loans.every((l) => l.loanType === loanType)) {
    throw new Error(
      "All selected loans must be the same type (Loaned to Others or Loaned to Self)."
    );
  }

  const name = String(formData.get("name") ?? "").trim() || loans[0].name;
  const interestRate = parseAmount(formData.get("interestRate"));

  const principal = loans.reduce((sum, l) => sum + l.principal, 0);
  const remainingBalance = loans.reduce((sum, l) => sum + l.remainingBalance, 0);
  const createdAt = loans.reduce(
    (earliest, l) => (l.createdAt < earliest ? l.createdAt : earliest),
    loans[0].createdAt
  );
  const middlemen = new Set(loans.map((l) => l.middleman ?? null));
  const middleman = middlemen.size === 1 ? loans[0].middleman : null;
  const fromBalance = loans.some((l) => l.fromBalance);
  const fromPrincipal = loans.filter((l) => l.fromBalance).reduce((sum, l) => sum + l.principal, 0);
  const fromRemaining = loans
    .filter((l) => l.fromBalance)
    .reduce((sum, l) => sum + l.remainingBalance, 0);

  const sourceTxns = await prisma.transaction.findMany({ where: { loanId: { in: loanIds } } });
  const txs: Record<string, number[]> = {};
  for (const loan of loans) {
    txs[loan.id] = sourceTxns.filter((t) => t.loanId === loan.id).map((t) => t.id);
  }

  const payload: ConsolidationPayload = { txs, fromPrincipal, fromRemaining };

  const newLoan = await prisma.$transaction(async (tx) => {
    const created = await tx.loan.create({
      data: {
        userId,
        name,
        middleman,
        principal,
        remainingBalance,
        interestRate,
        loanType,
        fromBalance,
        createdAt,
      },
    });

    await tx.transaction.updateMany({
      where: { loanId: { in: loanIds } },
      data: { loanId: created.id },
    });

    await tx.transaction.create({
      data: {
        loanId: created.id,
        type: "additional_principal",
        amount: 0,
        notes: `__consolidation__${JSON.stringify(payload)}`,
      },
    });

    for (const loan of loans) {
      await tx.loan.update({
        where: { id: loan.id },
        data: { status: "archived", name: `[Consolidated] ${loan.name}` },
      });
    }

    if (fromBalance) {
      await tx.expense.deleteMany({ where: { loanId: { in: loanIds } } });
      await tx.expense.create({
        data: {
          userId,
          name,
          amount: fromRemaining,
          principalAmount: fromPrincipal,
          source: "loan",
          loanId: created.id,
          status: fromRemaining > 0 ? "active" : "archived",
        },
      });
    }

    return created;
  });

  revalidatePath("/money-lent");
  revalidatePath("/funds");
  redirect(`/money-lent/${newLoan.id}`);
}

export async function unconsolidateLoans(consolidatedId: number) {
  const { userId } = await verifySession();

  const loan = await prisma.loan.findFirst({
    where: { id: consolidatedId, userId },
    include: { transactions: true },
  });
  if (!loan) throw new Error("Loan not found.");

  const marker = loan.transactions.find((t) => t.notes?.startsWith("__consolidation__"));
  if (!marker?.notes) throw new Error("This loan was not created by consolidation.");

  const payload = JSON.parse(marker.notes.replace("__consolidation__", "")) as ConsolidationPayload;

  const mappedTxIds = new Set(Object.values(payload.txs).flat());
  const extraTxns = loan.transactions.filter((t) => t.id !== marker.id && !mappedTxIds.has(t.id));
  if (extraTxns.length > 0) {
    throw new Error(
      "New payments have been recorded on this consolidated loan since it was created. Delete them before unconsolidating."
    );
  }

  await prisma.$transaction(async (tx) => {
    for (const [sourceLoanIdStr, txIds] of Object.entries(payload.txs)) {
      const sourceLoanId = Number(sourceLoanIdStr);
      if (txIds.length > 0) {
        await tx.transaction.updateMany({
          where: { id: { in: txIds } },
          data: { loanId: sourceLoanId },
        });
      }
      const sourceLoan = await tx.loan.findUnique({ where: { id: sourceLoanId } });
      if (!sourceLoan) continue;
      const restoredName = sourceLoan.name.startsWith("[Consolidated] ")
        ? sourceLoan.name.slice("[Consolidated] ".length)
        : sourceLoan.name;
      await tx.loan.update({
        where: { id: sourceLoanId },
        data: { status: "active", name: restoredName },
      });

      if (sourceLoan.fromBalance) {
        await tx.expense.create({
          data: {
            userId: sourceLoan.userId,
            name: restoredName,
            amount: sourceLoan.remainingBalance,
            principalAmount: sourceLoan.principal,
            source: "loan",
            loanId: sourceLoanId,
            status: sourceLoan.remainingBalance > 0 ? "active" : "archived",
          },
        });
      }
    }
    await tx.expense.deleteMany({ where: { loanId: consolidatedId } });
    await tx.transaction.delete({ where: { id: marker.id } });
    await tx.loan.delete({ where: { id: consolidatedId } });
  });

  revalidatePath("/money-lent");
  revalidatePath("/funds");
  redirect("/money-lent");
}

// ---------- Expenses ----------

export async function addExpense(formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Expense name is required.");
  const amount = parseAmount(formData.get("amount"));
  const date = parseDate(formData.get("date"));

  await prisma.expense.create({ data: { userId, name, amount, date, source: "manual" } });
  revalidatePath("/funds");
}

export async function archiveExpense(expenseId: number) {
  const { userId } = await verifySession();
  await prisma.expense.updateMany({ where: { id: expenseId, userId }, data: { status: "archived" } });
  revalidatePath("/funds");
}

export async function deleteExpense(expenseId: number) {
  const { userId } = await verifySession();
  await prisma.expense.updateMany({ where: { id: expenseId, userId }, data: { status: "trashed" } });
  revalidatePath("/funds");
}

export async function restoreExpense(expenseId: number) {
  const { userId } = await verifySession();
  await prisma.expense.updateMany({ where: { id: expenseId, userId }, data: { status: "active" } });
  revalidatePath("/funds");
}

export async function permanentDeleteExpense(expenseId: number) {
  const { userId } = await verifySession();
  await prisma.expense.deleteMany({ where: { id: expenseId, userId } });
  revalidatePath("/funds");
}

export async function getExpenseDeductionDetails(expenseId: number) {
  const { userId } = await verifySession();
  const expense = await prisma.expense.findFirst({ where: { id: expenseId, userId } });
  if (!expense?.loanId) return null;

  const payments = await prisma.transaction.findMany({
    where: { loanId: expense.loanId, type: "principal_payment" },
    orderBy: { transactionDate: "desc" },
  });

  const principalAmount = expense.principalAmount ?? 0;
  const currentAmount = expense.amount;
  return {
    principalAmount,
    currentAmount,
    totalDeducted: principalAmount - currentAmount,
    payments,
  };
}

// ---------- Bank balances ----------

export async function saveBankBalance(formData: FormData) {
  const { userId } = await verifySession();

  const idRaw = formData.get("id");
  const bankName = String(formData.get("bankName") ?? "").trim();
  if (!bankName) throw new Error("Bank name is required.");
  const amount = parseAmount(formData.get("amount"));

  if (idRaw) {
    await prisma.bankBalance.updateMany({
      where: { id: Number(idRaw), userId },
      data: { bankName, amount },
    });
  } else {
    await prisma.bankBalance.create({ data: { userId, bankName, amount } });
  }
  revalidatePath("/funds");
}

export async function deleteBankBalance(bankId: number) {
  const { userId } = await verifySession();
  await prisma.bankBalance.deleteMany({ where: { id: bankId, userId } });
  revalidatePath("/funds");
}

// ---------- Savings funds ----------

export async function createSavingsFund(formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Fund name is required.");
  const code = String(formData.get("code") ?? "").trim() || name.slice(0, 3).toUpperCase();
  const color = String(formData.get("color") ?? "#6366f1");
  const goal = parseAmount(formData.get("goal"));
  const perMonth = parseAmount(formData.get("perMonth"));

  const count = await prisma.savingsFund.count({ where: { userId } });
  await prisma.savingsFund.create({
    data: { userId, name, code, color, goal, perMonth, order: count },
  });
  revalidatePath("/funds");
}

export async function updateSavingsFund(id: number, formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Fund name is required.");
  const code = String(formData.get("code") ?? "").trim();
  const color = String(formData.get("color") ?? "#6366f1");
  const goal = parseAmount(formData.get("goal"));
  const perMonth = parseAmount(formData.get("perMonth"));

  await prisma.savingsFund.updateMany({
    where: { id, userId },
    data: { name, code, color, goal, perMonth },
  });
  revalidatePath("/funds");
}

export async function deleteSavingsFund(id: number) {
  const { userId } = await verifySession();
  await prisma.savingsFund.deleteMany({ where: { id, userId } });
  revalidatePath("/funds");
}

async function findOrCreateHeldAt(fundId: number, name: string) {
  const trimmed = name.trim();
  const accounts = await prisma.fundHeldAtAccount.findMany({ where: { fundId } });
  const existing = accounts.find((a) => a.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) return existing;
  return prisma.fundHeldAtAccount.create({ data: { fundId, name: trimmed } });
}

export async function addFundEntry(fundId: number, year: number, month: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.savingsFund.findFirstOrThrow({ where: { id: fundId, userId } });

  const amount = parseAmount(formData.get("amount"));
  const heldAtName = String(formData.get("heldAt") ?? "").trim();
  if (amount <= 0 || !heldAtName) return null;

  const heldAt = await findOrCreateHeldAt(fundId, heldAtName);
  await prisma.fundEntry.create({
    data: { fundId, year, month, amount, heldAtId: heldAt.id },
  });
  revalidatePath("/funds");
}

export async function deleteFundEntry(entryId: number) {
  const { userId } = await verifySession();
  await prisma.fundEntry.deleteMany({ where: { id: entryId, fund: { userId } } });
  revalidatePath("/funds");
}

export async function updateHeldAtRate(heldAtId: number, formData: FormData) {
  const { userId } = await verifySession();
  const rate = String(formData.get("rate") ?? "").trim() || null;
  await prisma.fundHeldAtAccount.updateMany({
    where: { id: heldAtId, fund: { userId } },
    data: { rate },
  });
  revalidatePath("/funds");
}

export async function addFundWithdrawal(fundId: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.savingsFund.findFirstOrThrow({ where: { id: fundId, userId } });

  const amount = parseAmount(formData.get("amount"));
  if (amount <= 0) return null;
  const note = String(formData.get("note") ?? "").trim() || null;
  const heldAtIdRaw = formData.get("heldAtId");
  const heldAtId = heldAtIdRaw ? Number(heldAtIdRaw) : null;
  const date = parseDate(formData.get("date"));

  await prisma.fundWithdrawal.create({
    data: { fundId, amount, note, heldAtId, date },
  });
  revalidatePath("/funds");
}

export async function deleteFundWithdrawal(id: number) {
  const { userId } = await verifySession();
  await prisma.fundWithdrawal.deleteMany({ where: { id, fund: { userId } } });
  revalidatePath("/funds");
}

// ---------- Salary: settings ----------
// Setting is a global key/value store, not scoped by user — matches the old
// app exactly (NOTES.md §4.5/§7.1). Still requires a valid session to touch.

const KNOWN_SETTING_KEYS = [
  "freelance_salary_type",
  "bills_salary_type",
  "savings_salary_type",
  "freelance_sss",
  "freelance_philhealth",
  "freelance_pagibig",
  "freelance_tax_type",
  "freelance_tax_amount",
  "freelance_tax_declared_salary",
  "freelance_payment_method",
] as const;

async function getSettingsMap() {
  const rows = await prisma.setting.findMany({ where: { key: { in: [...KNOWN_SETTING_KEYS] } } });
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    freelanceSalaryType: map.get("freelance_salary_type") ?? "both",
    billsSalaryType: map.get("bills_salary_type") ?? "both",
    savingsSalaryType: map.get("savings_salary_type") ?? "both",
    freelanceSss: parseFloat(map.get("freelance_sss") ?? "0") || 0,
    freelancePhilhealth: parseFloat(map.get("freelance_philhealth") ?? "0") || 0,
    freelancePagibig: parseFloat(map.get("freelance_pagibig") ?? "0") || 0,
    freelanceTaxType: map.get("freelance_tax_type") ?? "8_percent",
    freelanceTaxAmount: parseFloat(map.get("freelance_tax_amount") ?? "0") || 0,
    freelanceTaxDeclaredSalary: parseFloat(map.get("freelance_tax_declared_salary") ?? "0") || 0,
    freelancePaymentMethod: map.get("freelance_payment_method") ?? "Physical",
  };
}

function sectionApplies(setting: string, salaryType: string) {
  return setting === "both" || setting === salaryType;
}

export async function saveSalaryDefaults(formData: FormData) {
  await verifySession();

  const amountFields = new Set([
    "freelanceSss",
    "freelancePhilhealth",
    "freelancePagibig",
    "freelanceTaxAmount",
    "freelanceTaxDeclaredSalary",
  ]);

  const fieldMap: [string, string][] = [
    ["freelanceSalaryType", "freelance_salary_type"],
    ["billsSalaryType", "bills_salary_type"],
    ["savingsSalaryType", "savings_salary_type"],
    ["freelanceSss", "freelance_sss"],
    ["freelancePhilhealth", "freelance_philhealth"],
    ["freelancePagibig", "freelance_pagibig"],
    ["freelanceTaxType", "freelance_tax_type"],
    ["freelanceTaxAmount", "freelance_tax_amount"],
    ["freelanceTaxDeclaredSalary", "freelance_tax_declared_salary"],
    ["freelancePaymentMethod", "freelance_payment_method"],
  ];

  const entries: [string, string][] = [];
  for (const [formKey, settingKey] of fieldMap) {
    if (!formData.has(formKey)) continue;
    const raw = formData.get(formKey);
    const value = amountFields.has(formKey)
      ? String(parseAmount(raw))
      : formKey === "freelancePaymentMethod"
        ? raw === "Online"
          ? "Online"
          : "Physical"
        : String(raw ?? "");
    entries.push([settingKey, value]);
  }

  if (entries.length === 0) return;

  await prisma.$transaction(
    entries.map(([key, value]) =>
      prisma.setting.upsert({ where: { key }, update: { value }, create: { key, value } })
    )
  );

  revalidatePath("/salary");
}

// ---------- Salary: records & allocations ----------

export async function createSalaryRecord(formData: FormData) {
  const { userId } = await verifySession();

  const amount = parseAmount(formData.get("amount"));
  const month = parseDate(formData.get("month"));
  const salaryType = formData.get("salaryType") === "freelance" ? "freelance" : "employed";
  const frequency = String(formData.get("frequency") ?? "monthly");
  const dateReceived = parseDate(formData.get("dateReceived"));
  const period =
    salaryType === "employed" ? (formData.get("period") === "second" ? "second" : "first") : null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  const record = await prisma.salaryRecord.create({
    data: { userId, amount, month, salaryType, frequency, dateReceived, period, notes },
  });

  const settings = await getSettingsMap();
  const allocations: {
    salaryRecordId: number;
    category: string;
    amount: number;
    paymentMethod: string;
    notes: string;
  }[] = [];

  if (sectionApplies(settings.freelanceSalaryType, salaryType)) {
    if (settings.freelanceSss > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "SSS",
        amount: settings.freelanceSss,
        paymentMethod: settings.freelancePaymentMethod,
        notes: "Freelance Defaults",
      });
    if (settings.freelancePhilhealth > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "PhilHealth",
        amount: settings.freelancePhilhealth,
        paymentMethod: settings.freelancePaymentMethod,
        notes: "Freelance Defaults",
      });
    if (settings.freelancePagibig > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "Pag-IBIG",
        amount: settings.freelancePagibig,
        paymentMethod: settings.freelancePaymentMethod,
        notes: "Freelance Defaults",
      });

    const tax =
      settings.freelanceTaxType === "8_percent"
        ? settings.freelanceTaxDeclaredSalary * 0.08
        : settings.freelanceTaxAmount;
    if (tax > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "TAX",
        amount: tax,
        paymentMethod: settings.freelancePaymentMethod,
        notes: "Freelance Defaults",
      });
  }

  {
    const subs = await prisma.subscriptionDefault.findMany({ where: { userId } });
    for (const sub of subs) {
      const gate = sub.salaryTypeOverride ?? settings.billsSalaryType;
      if (sub.amount > 0 && sectionApplies(gate, salaryType))
        allocations.push({
          salaryRecordId: record.id,
          category: sub.name,
          amount: sub.amount,
          paymentMethod: sub.paymentMethod,
          notes: "Bills & Subscriptions",
        });
    }
  }

  {
    const goals = await prisma.savingsGoal.findMany({ where: { userId } });
    for (const goal of goals) {
      const gate = goal.salaryTypeOverride ?? settings.savingsSalaryType;
      if (goal.amount > 0 && sectionApplies(gate, salaryType))
        allocations.push({
          salaryRecordId: record.id,
          category: goal.name,
          amount: goal.amount,
          paymentMethod: goal.paymentMethod,
          notes: "Savings Goal",
        });
    }
  }

  if (salaryType === "employed") {
    const halfLabel = period === "second" ? "2nd Half" : "1st Half";
    const sss = parseAmount(formData.get("sssDeduction"));
    const philhealth = parseAmount(formData.get("philhealthDeduction"));
    const pagibig = parseAmount(formData.get("pagibigDeduction"));
    const tax = parseAmount(formData.get("taxDeduction"));
    if (sss > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "SSS",
        amount: sss,
        paymentMethod: "Physical",
        notes: `${halfLabel} Gov Benefits`,
      });
    if (philhealth > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "PhilHealth",
        amount: philhealth,
        paymentMethod: "Physical",
        notes: `${halfLabel} Gov Benefits`,
      });
    if (pagibig > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "Pag-IBIG",
        amount: pagibig,
        paymentMethod: "Physical",
        notes: `${halfLabel} Gov Benefits`,
      });
    if (tax > 0)
      allocations.push({
        salaryRecordId: record.id,
        category: "TAX",
        amount: tax,
        paymentMethod: "Physical",
        notes: `${halfLabel} Gov Benefits`,
      });
  }

  if (allocations.length > 0) {
    await prisma.salaryAllocation.createMany({ data: allocations });
  }

  revalidatePath("/salary");
}

export async function createSalaryAllocation(salaryRecordId: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.salaryRecord.findFirstOrThrow({ where: { id: salaryRecordId, userId } });

  const category = String(formData.get("category") ?? "Savings");
  const customCategory = String(formData.get("customCategory") ?? "").trim() || null;
  const amount = parseAmount(formData.get("amount"));
  const paymentMethod = formData.get("paymentMethod") === "Online" ? "Online" : "Physical";
  const providerChoice = String(formData.get("onlineProviderChoice") ?? "BPI");
  const onlineProvider =
    paymentMethod === "Online"
      ? providerChoice === "Others"
        ? String(formData.get("onlineProviderOther") ?? "").trim() || "Others"
        : providerChoice
      : null;
  const destination = String(formData.get("destination") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const date = parseDate(formData.get("date"));

  const deductFromLoan = formData.get("deductFromLoan") === "true";
  const linkedLoanIdRaw = formData.get("linkedLoanId");
  const linkedLoanId = linkedLoanIdRaw ? Number(linkedLoanIdRaw) : null;

  let loanId: number | null = null;
  let loanTransactionId: number | null = null;

  if (deductFromLoan && linkedLoanId) {
    await prisma.loan.findFirstOrThrow({ where: { id: linkedLoanId, userId } });

    const txn = await prisma.transaction.create({
      data: {
        loanId: linkedLoanId,
        type: "principal_payment",
        amount,
        notes: "Salary allocation payment",
        transactionDate: date,
      },
    });
    const loan = await prisma.loan.update({
      where: { id: linkedLoanId },
      data: { remainingBalance: { decrement: amount } },
    });
    if (loan.fromBalance) await syncLoanExpenseAmounts(loan);
    loanId = linkedLoanId;
    loanTransactionId = txn.id;
  }

  await prisma.salaryAllocation.create({
    data: {
      salaryRecordId,
      category,
      customCategory,
      amount,
      paymentMethod,
      onlineProvider,
      destination,
      notes,
      date,
      loanId,
      loanTransactionId,
    },
  });

  revalidatePath("/salary");
  revalidatePath("/money-lent");
  revalidatePath("/funds");
  revalidatePath("/allowance");
}

export async function deleteSalaryAllocation(id: number) {
  const { userId } = await verifySession();
  const allocation = await prisma.salaryAllocation.findFirstOrThrow({
    where: { id, salaryRecord: { userId } },
  });

  if (allocation.loanTransactionId && allocation.loanId) {
    const loan = await prisma.loan.update({
      where: { id: allocation.loanId },
      data: { remainingBalance: { increment: allocation.amount } },
    });
    await prisma.transaction.delete({ where: { id: allocation.loanTransactionId } });
    if (loan.fromBalance) await syncLoanExpenseAmounts(loan);
  }

  await prisma.salaryAllocation.delete({ where: { id } });
  revalidatePath("/salary");
  revalidatePath("/money-lent");
  revalidatePath("/funds");
  revalidatePath("/allowance");
}

export async function archiveSalaryRecord(id: number) {
  const { userId } = await verifySession();
  await prisma.salaryRecord.updateMany({ where: { id, userId }, data: { status: "archived" } });
  revalidatePath("/salary");
  revalidatePath("/allowance");
}

export async function deleteSalaryRecord(id: number) {
  const { userId } = await verifySession();
  await prisma.salaryRecord.updateMany({ where: { id, userId }, data: { status: "trashed" } });
  revalidatePath("/salary");
  revalidatePath("/allowance");
}

export async function restoreSalaryRecord(id: number) {
  const { userId } = await verifySession();
  await prisma.salaryRecord.updateMany({ where: { id, userId }, data: { status: "active" } });
  revalidatePath("/salary");
  revalidatePath("/allowance");
}

export async function permanentDeleteSalaryRecord(id: number) {
  const { userId } = await verifySession();
  await prisma.salaryRecord.findFirstOrThrow({ where: { id, userId } });

  const allocations = await prisma.salaryAllocation.findMany({
    where: { salaryRecordId: id, loanTransactionId: { not: null } },
  });
  for (const allocation of allocations) {
    if (!allocation.loanId || !allocation.loanTransactionId) continue;
    const loan = await prisma.loan.update({
      where: { id: allocation.loanId },
      data: { remainingBalance: { increment: allocation.amount } },
    });
    await prisma.transaction.delete({ where: { id: allocation.loanTransactionId } });
    if (loan.fromBalance) await syncLoanExpenseAmounts(loan);
  }

  await prisma.salaryRecord.delete({ where: { id } });
  revalidatePath("/salary");
  revalidatePath("/money-lent");
  revalidatePath("/funds");
  revalidatePath("/allowance");
}

// ---------- Allowance ----------

// Re-derives one month's allowance pool/spent totals server-side, mirroring
// getAllowanceMonths in src/lib/queries.ts -- used to independently verify
// the "exceeds the pool" check rather than trusting the client's math.
async function getAllowanceMonthTotals(userId: number, year: number, month: number) {
  const allocations = await prisma.salaryAllocation.findMany({
    where: { category: "Allowance", salaryRecord: { userId, status: "active" } },
    select: { amount: true, salaryRecord: { select: { month: true } } },
  });
  const pool = allocations
    .filter((a) => a.salaryRecord.month.getUTCFullYear() === year && a.salaryRecord.month.getUTCMonth() + 1 === month)
    .reduce((sum, a) => sum + a.amount, 0);

  const spentAgg = await prisma.allowanceExpense.aggregate({
    _sum: { amount: true },
    where: { userId, year, month },
  });
  const spent = spentAgg._sum.amount ?? 0;

  return { pool, spent };
}

export async function addAllowanceExpense(year: number, month: number, formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Please describe what the expense was for.");
  const amount = parseAmount(formData.get("amount"));
  if (amount <= 0) throw new Error("Amount must be greater than 0.");
  const paymentMethod = formData.get("paymentMethod") === "Online" ? "Online" : "Physical";
  const providerChoice = String(formData.get("onlineProviderChoice") ?? "BPI");
  const onlineProvider =
    paymentMethod === "Online"
      ? providerChoice === "Others"
        ? String(formData.get("onlineProviderOther") ?? "").trim() || "Others"
        : providerChoice
      : null;
  const notes = String(formData.get("notes") ?? "").trim() || null;
  const date = parseDate(formData.get("date"));
  const exceededSource = String(formData.get("exceededSource") ?? "").trim() || null;

  const { pool, spent } = await getAllowanceMonthTotals(userId, year, month);
  if (spent + amount > pool && !exceededSource) {
    throw new Error(
      "This expense would exceed this month's allowance. Please explain where the extra money is coming from."
    );
  }

  await prisma.allowanceExpense.create({
    data: { userId, year, month, name, amount, paymentMethod, onlineProvider, notes, date, exceededSource },
  });

  revalidatePath("/allowance");
}

export async function deleteAllowanceExpense(id: number) {
  const { userId } = await verifySession();
  await prisma.allowanceExpense.deleteMany({ where: { id, userId } });
  revalidatePath("/allowance");
}

// ---------- Salary: recurring defaults (bills/subscriptions, savings goals) ----------

export async function createSubscriptionDefault(formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Name is required.");
  const amount = parseAmount(formData.get("amount"));
  const category = String(formData.get("category") ?? "subscription");
  const paymentMethod = formData.get("paymentMethod") === "Online" ? "Online" : "Physical";
  const subscribedAt = parseDate(formData.get("subscribedAt"));
  const salaryTypeOverride = formData.has("salaryTypeOverride")
    ? String(formData.get("salaryTypeOverride"))
    : null;

  await prisma.subscriptionDefault.create({
    data: { userId, name, amount, category, paymentMethod, subscribedAt, salaryTypeOverride },
  });
  revalidatePath("/salary");
}

export async function updateSubscriptionDefault(id: number, formData: FormData) {
  const { userId } = await verifySession();
  const amount = parseAmount(formData.get("amount"));
  const paymentMethod = formData.get("paymentMethod") === "Online" ? "Online" : "Physical";
  const salaryTypeOverride = formData.has("salaryTypeOverride")
    ? String(formData.get("salaryTypeOverride"))
    : null;
  await prisma.subscriptionDefault.updateMany({
    where: { id, userId },
    data: { amount, paymentMethod, salaryTypeOverride },
  });
  revalidatePath("/salary");
}

export async function deleteSubscriptionDefault(id: number) {
  const { userId } = await verifySession();
  await prisma.subscriptionDefault.deleteMany({ where: { id, userId } });
  revalidatePath("/salary");
}

export async function createSavingsGoal(formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("name") ?? "").trim();
  if (!name) throw new Error("Name is required.");
  const amount = parseAmount(formData.get("amount"));
  const category = String(formData.get("category") ?? "other");
  const paymentMethod = formData.get("paymentMethod") === "Online" ? "Online" : "Physical";
  const salaryTypeOverride = formData.has("salaryTypeOverride")
    ? String(formData.get("salaryTypeOverride"))
    : null;

  await prisma.savingsGoal.create({
    data: { userId, name, amount, category, paymentMethod, salaryTypeOverride },
  });
  revalidatePath("/salary");
}

export async function updateSavingsGoal(id: number, formData: FormData) {
  const { userId } = await verifySession();
  const amount = parseAmount(formData.get("amount"));
  const paymentMethod = formData.get("paymentMethod") === "Online" ? "Online" : "Physical";
  const salaryTypeOverride = formData.has("salaryTypeOverride")
    ? String(formData.get("salaryTypeOverride"))
    : null;
  await prisma.savingsGoal.updateMany({
    where: { id, userId },
    data: { amount, paymentMethod, salaryTypeOverride },
  });
  revalidatePath("/salary");
}

export async function deleteSavingsGoal(id: number) {
  const { userId } = await verifySession();
  await prisma.savingsGoal.deleteMany({ where: { id, userId } });
  revalidatePath("/salary");
}

// ---------- Salary: Budget Tracker ----------

export async function createIncomeSource() {
  const { userId } = await verifySession();
  const count = await prisma.incomeSource.count({ where: { userId } });
  await prisma.incomeSource.create({ data: { userId, name: "New Source", order: count } });
  revalidatePath("/salary");
}

export async function updateIncomeSourceName(id: number, formData: FormData) {
  const { userId } = await verifySession();
  const name = String(formData.get("name") ?? "").trim() || "New Source";
  await prisma.incomeSource.updateMany({ where: { id, userId }, data: { name } });
  revalidatePath("/salary");
}

export async function deleteIncomeSource(id: number) {
  const { userId } = await verifySession();
  await prisma.incomeSource.deleteMany({ where: { id, userId } });
  revalidatePath("/salary");
}

export async function addIncomeSplit(sourceId: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.incomeSource.findFirstOrThrow({ where: { id: sourceId, userId } });

  const label = String(formData.get("label") ?? "").trim() || "Split";
  const amount = parseAmount(formData.get("amount"));
  await prisma.incomeSplit.create({ data: { sourceId, label, amount } });
  revalidatePath("/salary");
}

export async function updateIncomeSplit(id: number, formData: FormData) {
  const { userId } = await verifySession();
  const label = String(formData.get("label") ?? "").trim() || "Split";
  const amount = parseAmount(formData.get("amount"));
  await prisma.incomeSplit.updateMany({
    where: { id, source: { userId } },
    data: { label, amount },
  });
  revalidatePath("/salary");
}

export async function deleteIncomeSplit(id: number) {
  const { userId } = await verifySession();
  await prisma.incomeSplit.deleteMany({ where: { id, source: { userId } } });
  revalidatePath("/salary");
}

export async function addBudgetCategory(sourceId: number, formData: FormData) {
  const { userId } = await verifySession();
  await prisma.incomeSource.findFirstOrThrow({ where: { id: sourceId, userId } });

  const name = String(formData.get("name") ?? "").trim() || "Category";
  const mode = formData.get("mode") === "fixed" ? "fixed" : "percent";
  const value = parseAmount(formData.get("value"));
  const cutoffSplitCount = parseInt(String(formData.get("cutoffSplitCount") ?? "0"), 10) || 0;

  await prisma.budgetCategory.create({
    data: { sourceId, name, mode, value, cutoffSplitCount, hex: randomColor() },
  });
  revalidatePath("/salary");
}

export async function updateBudgetCategory(id: number, formData: FormData) {
  const { userId } = await verifySession();
  const name = String(formData.get("name") ?? "").trim() || "Category";
  const mode = formData.get("mode") === "fixed" ? "fixed" : "percent";
  const value = parseAmount(formData.get("value"));
  const cutoffSplitCount = parseInt(String(formData.get("cutoffSplitCount") ?? "0"), 10) || 0;

  await prisma.budgetCategory.updateMany({
    where: { id, source: { userId } },
    data: { name, mode, value, cutoffSplitCount },
  });
  revalidatePath("/salary");
}

export async function deleteBudgetCategory(id: number) {
  const { userId } = await verifySession();
  await prisma.budgetCategory.deleteMany({ where: { id, source: { userId } } });
  revalidatePath("/salary");
}

// ---------- Electricity ----------

export async function createProperty(formData: FormData) {
  const { userId } = await verifySession();

  const name = String(formData.get("propertyName") ?? "").trim();
  const strategy =
    formData.get("strategy") === "SHARED_LOSS_SPLIT" ? "SHARED_LOSS_SPLIT" : "MAIN_TENANT_RESIDUAL";

  const tenantNames = formData.getAll("tenantName").map((v) => String(v).trim());
  const tenantStartingReadingsRaw = formData.getAll("tenantStartingReading").map((v) => String(v));
  const mainMeterHolderIndexRaw = formData.get("mainMeterHolder");

  if (!name) return { error: "Property name is required." };
  if (tenantNames.length === 0 || tenantNames.every((n) => !n)) {
    return { error: "Add at least one tenant." };
  }
  if (tenantNames.some((n) => !n)) {
    return { error: "Every tenant needs a name." };
  }

  const mainIndex =
    strategy === "MAIN_TENANT_RESIDUAL" && mainMeterHolderIndexRaw !== null
      ? parseInt(String(mainMeterHolderIndexRaw), 10)
      : -1;

  if (strategy === "MAIN_TENANT_RESIDUAL" && (!Number.isInteger(mainIndex) || mainIndex < 0 || mainIndex >= tenantNames.length)) {
    return { error: "Pick which tenant is the main meter holder." };
  }

  const tenantsData: {
    name: string;
    isMainMeterHolder: boolean;
    startingReading: number | null;
    displayOrder: number;
  }[] = [];

  for (let i = 0; i < tenantNames.length; i++) {
    const isMain = i === mainIndex;
    let startingReading: number | null = null;
    if (!isMain) {
      const n = parseFloat(tenantStartingReadingsRaw[i] ?? "");
      if (!Number.isFinite(n)) {
        return { error: `Enter a starting reading for ${tenantNames[i]}.` };
      }
      startingReading = n;
    }
    tenantsData.push({ name: tenantNames[i], isMainMeterHolder: isMain, startingReading, displayOrder: i });
  }

  const property = await prisma.property.create({
    data: { userId, name, strategy, tenants: { create: tenantsData } },
  });

  revalidatePath("/electricity");
  redirect(`/electricity/${property.id}`);
}

export async function renameProperty(propertyId: number, formData: FormData) {
  const { userId } = await verifySession();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return; // "required" on the input already prevents this in the common case

  await prisma.property.updateMany({ where: { id: propertyId, userId }, data: { name } });
  revalidatePath("/electricity");
  revalidatePath(`/electricity/${propertyId}`);
}

export async function renameTenant(tenantId: number, propertyId: number, formData: FormData) {
  const { userId } = await verifySession();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;

  await prisma.tenant.updateMany({ where: { id: tenantId, property: { userId } }, data: { name } });
  revalidatePath(`/electricity/${propertyId}`);
}

export async function updateTenantStartingReading(tenantId: number, propertyId: number, formData: FormData) {
  const { userId } = await verifySession();
  const startingReading = parseAmount(formData.get("startingReading"));
  await prisma.tenant.updateMany({
    where: { id: tenantId, property: { userId } },
    data: { startingReading },
  });
  revalidatePath(`/electricity/${propertyId}`);
}

export async function createBillingPeriod(propertyId: number, formData: FormData) {
  const { userId } = await verifySession();
  const property = await prisma.property.findFirstOrThrow({
    where: { id: propertyId, userId },
    include: { tenants: { orderBy: { displayOrder: "asc" } } },
  });

  const monthValue = String(formData.get("month") ?? "");
  if (!monthValue) return { error: "Pick a month." };
  const month = new Date(`${monthValue}-01T00:00:00.000Z`);

  const existing = await prisma.billingPeriod.findFirst({ where: { propertyId, month } });
  if (existing) {
    return {
      error:
        existing.status === "trashed"
          ? "A billing period for that month is in the bin -- restore it instead of creating a new one."
          : "A billing period already exists for that month.",
    };
  }

  const totalBillPhp = parseAmount(formData.get("totalBillPhp"));
  const totalKwh = parseAmount(formData.get("totalKwh"));
  if (totalBillPhp <= 0 || totalKwh <= 0) {
    return { error: "Enter the receipt's total bill and total kWh." };
  }

  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const onlineProvider = String(formData.get("onlineProvider") ?? "").trim() || null;
  const notes = String(formData.get("notes") ?? "").trim() || null;

  // Resolve each submeter tenant's previous reading: the most recent earlier
  // period's reading, falling back to their starting baseline. One batched
  // query across every tenant instead of one round trip each -- against a
  // remote database that's the difference between 1 round trip and N.
  const submeterTenantIds = property.tenants.filter((t) => !t.isMainMeterHolder).map((t) => t.id);
  const priorReadings = submeterTenantIds.length
    ? await prisma.meterReading.findMany({
        where: { tenantId: { in: submeterTenantIds }, billingPeriod: { month: { lt: month } } },
        orderBy: { billingPeriod: { month: "desc" } },
        select: { tenantId: true, cumulativeKwh: true },
      })
    : [];
  const mostRecentPriorReading = new Map<number, number>();
  for (const r of priorReadings) {
    if (!mostRecentPriorReading.has(r.tenantId)) mostRecentPriorReading.set(r.tenantId, r.cumulativeKwh);
  }

  const previousByTenant = new Map<number, number | null>();
  for (const tenant of property.tenants) {
    if (tenant.isMainMeterHolder) continue;
    previousByTenant.set(tenant.id, mostRecentPriorReading.get(tenant.id) ?? tenant.startingReading ?? null);
  }

  const cumulativeByTenant = new Map<number, number>();
  for (const tenant of property.tenants) {
    if (tenant.isMainMeterHolder) continue;
    const cumulative = parseAmount(formData.get(`reading_${tenant.id}`));
    const previous = previousByTenant.get(tenant.id);
    // A cumulative meter reading can never decrease -- reject rather than
    // silently compute a nonsense (or negative) kWh delta.
    if (previous !== null && previous !== undefined && cumulative < previous) {
      return {
        error: `${tenant.name}'s reading (${cumulative}) can't be lower than their previous reading (${previous}).`,
      };
    }
    cumulativeByTenant.set(tenant.id, cumulative);
  }

  const usageInputs = property.tenants.map((tenant) => {
    if (tenant.isMainMeterHolder) {
      return { tenantId: tenant.id, isMainMeterHolder: true, kwhUsed: 0 };
    }
    const previous = previousByTenant.get(tenant.id) ?? 0;
    const cumulative = cumulativeByTenant.get(tenant.id)!;
    return { tenantId: tenant.id, isMainMeterHolder: false, kwhUsed: cumulative - previous };
  });

  const results = calculateBill(property.strategy as "MAIN_TENANT_RESIDUAL" | "SHARED_LOSS_SPLIT", {
    totalBillPhp,
    totalKwh,
    tenants: usageInputs,
  });

  const period = await prisma.billingPeriod.create({
    data: {
      propertyId,
      month,
      totalBillCentavos: toCentavos(totalBillPhp),
      totalKwh,
      paymentMethod,
      onlineProvider,
      notes,
      readings: {
        create: Array.from(cumulativeByTenant.entries()).map(([tenantId, cumulativeKwh]) => ({
          tenantId,
          cumulativeKwh,
        })),
      },
      billLines: {
        create: results.map((r) => ({
          tenantId: r.tenantId,
          kwhUsed: r.kwhUsed,
          lossShareKwh: r.lossShareKwh,
          finalBillCentavos: toCentavos(r.finalBillPhp),
        })),
      },
    },
  });

  revalidatePath(`/electricity/${propertyId}`);
  redirect(`/electricity/${propertyId}/periods/${period.id}`);
}

export async function setTenantPaymentStatus(
  billLineId: number,
  periodId: number,
  propertyId: number,
  status: string
) {
  const { userId } = await verifySession();
  const normalized = status === "PAID" || status === "PARTIAL" ? status : "UNPAID";

  await prisma.tenantBillLine.updateMany({
    where: { id: billLineId, billingPeriod: { property: { userId } } },
    data: { paymentStatus: normalized },
  });

  revalidatePath(`/electricity/${propertyId}/periods/${periodId}`);
  revalidatePath(`/electricity/${propertyId}`);
}

export async function updateBillingPeriodTotals(periodId: number, propertyId: number, formData: FormData) {
  const { userId } = await verifySession();

  const totalBillPhp = parseAmount(formData.get("totalBillPhp"));
  const totalKwh = parseAmount(formData.get("totalKwh"));
  if (totalBillPhp <= 0 || totalKwh <= 0) {
    return { error: "Enter the receipt's total bill and total kWh." };
  }
  const paymentMethod = String(formData.get("paymentMethod") ?? "").trim() || null;
  const onlineProvider = String(formData.get("onlineProvider") ?? "").trim() || null;

  const period = await prisma.billingPeriod.findFirst({
    where: { id: periodId, propertyId, property: { userId } },
    include: { property: { select: { strategy: true } }, billLines: true },
  });
  if (!period) return { error: "Billing period not found." };

  // Correcting the receipt's totals doesn't change any tenant's metered
  // usage (their kWh deltas come from meter readings, untouched here) --
  // only the rate/split those figures produce, so recompute from each
  // line's existing kwhUsed against the corrected totals.
  const tenants = await prisma.tenant.findMany({
    where: { id: { in: period.billLines.map((l) => l.tenantId) } },
    select: { id: true, isMainMeterHolder: true },
  });
  const isMainById = new Map(tenants.map((t) => [t.id, t.isMainMeterHolder]));
  const usage: TenantUsageInput[] = period.billLines.map((l) => ({
    tenantId: l.tenantId,
    isMainMeterHolder: isMainById.get(l.tenantId) ?? false,
    kwhUsed: l.kwhUsed,
  }));

  const results = calculateBill(period.property.strategy as "MAIN_TENANT_RESIDUAL" | "SHARED_LOSS_SPLIT", {
    totalBillPhp,
    totalKwh,
    tenants: usage,
  });

  await prisma.$transaction([
    prisma.billingPeriod.update({
      where: { id: periodId },
      data: { totalBillCentavos: toCentavos(totalBillPhp), totalKwh, paymentMethod, onlineProvider },
    }),
    ...results.map((r) =>
      prisma.tenantBillLine.update({
        where: { billingPeriodId_tenantId: { billingPeriodId: periodId, tenantId: r.tenantId } },
        data: { finalBillCentavos: toCentavos(r.finalBillPhp), lossShareKwh: r.lossShareKwh },
      })
    ),
  ]);

  revalidatePath(`/electricity/${propertyId}/periods/${periodId}`);
  revalidatePath(`/electricity/${propertyId}`);
}

export async function archiveBillingPeriod(periodId: number, propertyId: number) {
  const { userId } = await verifySession();
  await prisma.billingPeriod.updateMany({
    where: { id: periodId, propertyId, property: { userId } },
    data: { status: "archived" },
  });
  revalidatePath(`/electricity/${propertyId}`);
}

export async function trashBillingPeriod(periodId: number, propertyId: number) {
  const { userId } = await verifySession();
  await prisma.billingPeriod.updateMany({
    where: { id: periodId, propertyId, property: { userId } },
    data: { status: "trashed" },
  });
  revalidatePath(`/electricity/${propertyId}`);
}

export async function restoreBillingPeriod(periodId: number, propertyId: number) {
  const { userId } = await verifySession();
  await prisma.billingPeriod.updateMany({
    where: { id: periodId, propertyId, property: { userId } },
    data: { status: "active" },
  });
  revalidatePath(`/electricity/${propertyId}`);
}

export async function permanentDeleteBillingPeriod(periodId: number, propertyId: number) {
  const { userId } = await verifySession();
  await prisma.billingPeriod.deleteMany({ where: { id: periodId, propertyId, property: { userId } } });
  revalidatePath(`/electricity/${propertyId}`);
}

async function cascadePropertyPeriodsStatus(propertyId: number, status: string) {
  // Archiving/trashing/restoring a property cascades onto its billing
  // periods, mirroring how archiveLoan/trashLoan cascade onto linked
  // Expenses. Periods already permanently deleted are unaffected (there's
  // nothing left to cascade onto); periods a user individually
  // archived/trashed while the property was active are swept along too --
  // there's no independent "this period is archived on purpose, don't touch
  // it" state worth preserving separately from the property's own status.
  await prisma.billingPeriod.updateMany({ where: { propertyId }, data: { status } });
}

export async function archiveProperty(propertyId: number) {
  const { userId } = await verifySession();
  await prisma.property.updateMany({ where: { id: propertyId, userId }, data: { status: "archived" } });
  await cascadePropertyPeriodsStatus(propertyId, "archived");
  revalidatePath("/electricity");
  revalidatePath(`/electricity/${propertyId}`);
}

export async function trashProperty(propertyId: number) {
  const { userId } = await verifySession();
  await prisma.property.updateMany({ where: { id: propertyId, userId }, data: { status: "trashed" } });
  await cascadePropertyPeriodsStatus(propertyId, "trashed");
  revalidatePath("/electricity");
  revalidatePath(`/electricity/${propertyId}`);
}

export async function restoreProperty(propertyId: number) {
  const { userId } = await verifySession();
  await prisma.property.updateMany({ where: { id: propertyId, userId }, data: { status: "active" } });
  await cascadePropertyPeriodsStatus(propertyId, "active");
  revalidatePath("/electricity");
  revalidatePath(`/electricity/${propertyId}`);
}

export async function permanentDeleteProperty(propertyId: number) {
  const { userId } = await verifySession();
  await prisma.property.deleteMany({ where: { id: propertyId, userId } });
  revalidatePath("/electricity");
  redirect("/electricity");
}

// ---------- Electricity: Import (inverse of the Export route) ----------

const IMPORT_STRATEGY_LABELS: Record<string, string> = {
  MAIN_TENANT_RESIDUAL: "One tenant is the main meter",
  SHARED_LOSS_SPLIT: "All tenants share one main meter",
};
const IMPORT_STRATEGY_BY_LABEL = new Map(
  Object.entries(IMPORT_STRATEGY_LABELS).map(([strategy, label]) => [label, strategy])
);

const EXPECTED_EXPORT_HEADERS = [
  "Property",
  "Billing Mode",
  "Month",
  "Tenant",
  "Cumulative Reading (kWh)",
  "kWh Used",
  "Loss Share (kWh)",
  "Tenant Bill (PHP)",
  "Payment Status",
  "Period Total Bill (PHP)",
  "Period Total kWh",
  "Payment Method",
];

type ImportRow = {
  propertyName: string;
  strategy: string;
  month: Date;
  tenantName: string;
  cumulativeKwh: number | null;
  kwhUsed: number;
  lossShareKwh: number;
  finalBillPhp: number;
  paymentStatus: string;
  totalBillCentavos: number;
  totalKwh: number;
  paymentMethod: string | null;
};

function cellText(row: ExcelJS.Row, col: number): string {
  const v = row.getCell(col).value;
  return v === null || v === undefined ? "" : String(v).trim();
}
function cellNumberOrNull(row: ExcelJS.Row, col: number): number | null {
  const v = row.getCell(col).value;
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export async function importElectricityBackup(formData: FormData) {
  const { userId } = await verifySession();

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file exported from this app's Export button." };
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    return { error: "Couldn't read that file -- make sure it's an .xlsx exported from this app." };
  }

  const sheet = workbook.worksheets[0];
  if (!sheet) return { error: "That file has no sheets." };

  const headerRow = sheet.getRow(1);
  const actualHeaders = EXPECTED_EXPORT_HEADERS.map((_, i) => cellText(headerRow, i + 1));
  if (actualHeaders.join("|") !== EXPECTED_EXPORT_HEADERS.join("|")) {
    return { error: "That file's columns don't match this app's Export format -- re-export and try again." };
  }

  const rows: ImportRow[] = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    if (!row.hasValues) continue;

    const propertyName = cellText(row, 1);
    const strategyLabel = cellText(row, 2);
    const monthText = cellText(row, 3);
    const strategy = IMPORT_STRATEGY_BY_LABEL.get(strategyLabel);
    const monthMatch = /^(\d{4})-(\d{2})$/.exec(monthText);
    if (!propertyName || !strategy || !monthMatch) {
      return { error: `Row ${r} doesn't look like a valid export row -- re-export and try again.` };
    }

    rows.push({
      propertyName,
      strategy,
      month: new Date(Date.UTC(Number(monthMatch[1]), Number(monthMatch[2]) - 1, 1)),
      tenantName: cellText(row, 4),
      cumulativeKwh: cellNumberOrNull(row, 5),
      kwhUsed: cellNumberOrNull(row, 6) ?? 0,
      lossShareKwh: cellNumberOrNull(row, 7) ?? 0,
      finalBillPhp: cellNumberOrNull(row, 8) ?? 0,
      paymentStatus: cellText(row, 9) || "UNPAID",
      totalBillCentavos: toCentavos(cellNumberOrNull(row, 10) ?? 0),
      totalKwh: cellNumberOrNull(row, 11) ?? 0,
      paymentMethod: cellText(row, 12) || null,
    });
  }

  if (rows.length === 0) return { error: "That file has no data rows." };

  const propertyNames = Array.from(new Set(rows.map((r) => r.propertyName)));
  const existing = await prisma.property.findFirst({ where: { userId, name: { in: propertyNames } } });
  if (existing) {
    return { error: `A property named "${existing.name}" already exists -- rename or remove it first.` };
  }

  const warnings: string[] = [];

  // Batched to keep round trips low: against a remote database each
  // `await tx.x.create()` is a real network call, and this app's real
  // history (2 properties, 28 periods, ~64 tenant-period rows) individually
  // created would run ~140 of them sequentially inside one transaction --
  // comfortably instant against local SQLite, but easily enough to blow
  // past Prisma's 5s default interactive-transaction timeout against a
  // real remote Turso connection (surfaces as a generic server error).
  // Only BillingPeriod still needs a per-row round trip (createMany can't
  // return generated ids on SQLite) -- everything else is one createMany
  // call total.
  await prisma.$transaction(
    async (tx) => {
      const allReadings: { billingPeriodId: number; tenantId: number; cumulativeKwh: number }[] = [];
      const allBillLines: {
        billingPeriodId: number;
        tenantId: number;
        kwhUsed: number;
        lossShareKwh: number;
        finalBillCentavos: number;
        paymentStatus: string;
      }[] = [];

      for (const propertyName of propertyNames) {
        const propertyRows = rows.filter((r) => r.propertyName === propertyName);
        const strategy = propertyRows[0].strategy;

        const tenantNames: string[] = [];
        for (const r of propertyRows) if (!tenantNames.includes(r.tenantName)) tenantNames.push(r.tenantName);

        const tenantMeta = new Map<string, { isMain: boolean; startingReading: number | null }>();
        for (const tenantName of tenantNames) {
          const tenantRows = propertyRows.filter((r) => r.tenantName === tenantName);
          const isMain = tenantRows.every((r) => r.cumulativeKwh === null);
          const firstReading = tenantRows
            .slice()
            .sort((a, b) => a.month.getTime() - b.month.getTime())
            .find((r) => r.cumulativeKwh !== null);
          const startingReading =
            !isMain && firstReading
              ? Math.round((firstReading.cumulativeKwh! - firstReading.kwhUsed) * 100) / 100
              : null;
          tenantMeta.set(tenantName, { isMain, startingReading });
        }

        const property = await tx.property.create({ data: { userId, name: propertyName, strategy } });

        const tenantIdByName = new Map<string, number>();
        for (let i = 0; i < tenantNames.length; i++) {
          const meta = tenantMeta.get(tenantNames[i])!;
          const tenant = await tx.tenant.create({
            data: {
              propertyId: property.id,
              name: tenantNames[i],
              isMainMeterHolder: meta.isMain,
              startingReading: meta.startingReading,
              displayOrder: i,
            },
          });
          tenantIdByName.set(tenantNames[i], tenant.id);
        }

        const months = Array.from(new Set(propertyRows.map((r) => r.month.getTime()))).sort();

        await tx.billingPeriod.createMany({
          data: months.map((monthTime) => {
            const first = propertyRows.find((r) => r.month.getTime() === monthTime)!;
            return {
              propertyId: property.id,
              month: first.month,
              totalBillCentavos: first.totalBillCentavos,
              totalKwh: first.totalKwh,
              paymentMethod: first.paymentMethod,
            };
          }),
        });
        const createdPeriods = await tx.billingPeriod.findMany({
          where: { propertyId: property.id },
          select: { id: true, month: true },
        });
        const periodIdByMonth = new Map(createdPeriods.map((p) => [p.month.getTime(), p.id]));

        for (const monthTime of months) {
          const periodRows = propertyRows.filter((r) => r.month.getTime() === monthTime);
          const first = periodRows[0];
          const periodId = periodIdByMonth.get(monthTime)!;

          const usage: TenantUsageInput[] = periodRows.map((r) => ({
            tenantId: tenantIdByName.get(r.tenantName)!,
            isMainMeterHolder: tenantMeta.get(r.tenantName)!.isMain,
            kwhUsed: r.kwhUsed,
          }));
          const results = calculateBill(strategy as "MAIN_TENANT_RESIDUAL" | "SHARED_LOSS_SPLIT", {
            totalBillPhp: centavosToPhp(first.totalBillCentavos),
            totalKwh: first.totalKwh,
            tenants: usage,
          });

          for (const r of periodRows) {
            const tenantId = tenantIdByName.get(r.tenantName)!;
            if (!tenantMeta.get(r.tenantName)!.isMain && r.cumulativeKwh !== null) {
              allReadings.push({ billingPeriodId: periodId, tenantId, cumulativeKwh: r.cumulativeKwh });
            }
            const result = results.find((res) => res.tenantId === tenantId)!;
            if (Math.abs(result.finalBillPhp - r.finalBillPhp) > 0.02) {
              warnings.push(
                `${propertyName} / ${r.tenantName} / ${first.month.toISOString().slice(0, 7)}: file says ₱${r.finalBillPhp.toFixed(2)}, recomputed ₱${result.finalBillPhp.toFixed(2)}`
              );
            }
            allBillLines.push({
              billingPeriodId: periodId,
              tenantId,
              kwhUsed: result.kwhUsed,
              lossShareKwh: result.lossShareKwh,
              finalBillCentavos: toCentavos(result.finalBillPhp),
              paymentStatus: r.paymentStatus,
            });
          }
        }
      }

      if (allReadings.length > 0) await tx.meterReading.createMany({ data: allReadings });
      if (allBillLines.length > 0) await tx.tenantBillLine.createMany({ data: allBillLines });
    },
    { timeout: 30000 }
  );

  revalidatePath("/electricity");
  return {
    error: null,
    imported: { properties: propertyNames.length, rows: rows.length },
    warnings,
  };
}
