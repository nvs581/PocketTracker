import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionPayload } from "@/lib/session";
import { isV2Deployment } from "@/lib/v2-staging-config";
import { claimReceipt, couldBeReceiptRace, receiptDecision } from "@/lib/v2-mutation-receipts";
import type { Expense, Bank } from "@/app/v2-demo/funds-demo-links";
import type { DemoFund } from "@/app/v2-demo/funds-demo-math";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const staging = () => isV2Deployment();
const dateOk = (date: unknown): date is string =>
  typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !Number.isNaN(Date.parse(date + "T00:00:00Z")) &&
  new Date(date + "T00:00:00Z").toISOString().slice(0, 10) === date;
const moneyOk = (x: unknown, zeroAllowed = false): x is number =>
  typeof x === "number" && Number.isFinite(x) && (zeroAllowed ? x >= 0 : x > 0) &&
  Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;
const round = (n: number) => Math.round(n * 100) / 100;

async function getState(userId: number): Promise<{ expenses: Expense[]; banks: Bank[]; funds: DemoFund[] }> {
  const [expenses, banks, funds] = await Promise.all([
    prisma.expense.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      include: { loan: { include: { transactions: { where: { type: "principal_payment" } } } } },
    }),
    prisma.bankBalance.findMany({
      where: { userId }, orderBy: { id: "asc" },
      include: { edits: { orderBy: { editedAt: "desc" } } },
    }),
    prisma.savingsFund.findMany({
      where: { userId }, orderBy: { order: "asc" },
      include: {
        heldAt: true,
        entries: { include: { heldAt: { select: { name: true } } } },
        withdrawals: { include: { heldAt: { select: { name: true } } } },
      },
    }),
  ]);
  return {
    expenses: expenses.map((row) => ({
      id: row.id, name: row.name, amount: row.amount,
      date: row.date.toISOString().slice(0, 10),
      source: row.source as "manual" | "loan",
      status: row.status as Expense["status"],
      loanId: row.loanId ?? undefined,
      principal: row.principalAmount ?? undefined,
      deductions: row.loan?.transactions.map((tx) => ({
        date: tx.transactionDate.toISOString().slice(0, 10), amount: tx.amount,
      })) ?? [],
    })),
    banks: banks.map((b) => ({
      id: b.id, name: b.bankName, amount: b.amount,
      history: b.edits.map((edit) => ({
        at: edit.editedAt.toISOString(), previousName: edit.previousName,
        name: edit.name, previousAmount: edit.previousAmountCentavos / 100,
        amount: edit.amountCentavos / 100,
      })),
    })),
    funds: funds.map((f) => ({
      id: f.id, name: f.name, code: f.code, color: f.color, goal: f.goal, perMonth: f.perMonth,
      accounts: f.heldAt.map((a) => ({ name: a.name, rate: a.rate ?? "" })),
      entries: f.entries.map((e) => ({ id: e.id, amount: e.amount, year: e.year, month: e.month, heldAt: e.heldAt.name })),
      withdrawals: f.withdrawals.map((w) => ({
        id: w.id, amount: w.amount,
        date: w.date.toISOString().slice(0, 10), note: w.note ?? "",
        heldAt: w.heldAt?.name ?? "Unknown account",
      })),
    })),
  };
}
type Input =
  | { action: "expense-create"; name: string; amount: number; date: string }
  | { action: "expense-status"; ids: number[]; status: string }
  | { action: "expense-delete"; ids: number[] }
  | { action: "bank-delete"; id: number }
  | { action: "fund-delete"; id: number }
  | { action: "deposit-delete"; fundId: number; entryId: number }
  | { action: "withdrawal-delete"; fundId: number; withdrawalId: number }
  | { action: "account-rate"; fundId: number; name: string; rate: string }
  | { action: "bank-save"; id: number | null; name: string; amount: number }
  | { action: "fund-save"; id: number | null; name: string; code: string; color: string; goal: number; perMonth: number }
  | { action: "deposit"; fundId: number; year: number; month: number; heldAt: string; amount: number }
  | { action: "withdrawal"; fundId: number; heldAt: string; amount: number; date: string; note: string };

export async function GET() {
  if (!staging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again.", 401);
  try { return NextResponse.json(await getState(session.userId), { headers }); }
  catch { return bad("Funds records could not be loaded.", 503); }
}
export async function POST(request: NextRequest) {
  if (!staging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again before saving.", 401);
  let input: Input & { mutationId?: string };
  try { input = await request.json() as Input; }
  catch { return bad("Invalid Funds request."); }
  if (!input || typeof input.action !== "string") return bad("Invalid Funds request.");
  const userId = session.userId;
  const needsReceipt = ["expense-create", "deposit", "withdrawal"].includes(input.action) ||
    ((input.action === "bank-save" || input.action === "fund-save") && input.id === null);
  try {
    if (needsReceipt) {
      const decision = await receiptDecision(input, userId);
      if (decision === "missing") return bad("Reload this page before saving a financial change.", 409);
      if (decision === "conflict") return bad("This save identifier belongs to another request.", 409);
      if (decision === "replay") return NextResponse.json(await getState(userId), { headers });
    }
    if (input.action === "expense-create") {
      if (typeof input.name !== "string" || !input.name.trim() ||
        input.name.length > 120 || !moneyOk(input.amount) || !dateOk(input.date)) {
        return bad("Enter a name, positive amount and valid expense date.");
      }
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        await tx.expense.create({
          data: {
            userId, name: input.name.trim(), amount: round(input.amount),
            date: new Date(input.date + "T00:00:00Z"), source: "manual",
          },
        });
      });
    } else if (input.action === "expense-status") {
      if (!Array.isArray(input.ids) || !input.ids.length || input.ids.length > 100 ||
        !input.ids.every((v) => Number.isSafeInteger(v) && v > 0) ||
        !["active", "archived", "trashed"].includes(input.status)) return bad("Invalid expense selection.");
      // Never let Funds mutate a linked loan; its status comes from Money Lent.
      const matches = await prisma.expense.count({
        where: { id: { in: input.ids }, userId, source: "manual" },
      });
      if (matches !== new Set(input.ids).size) return bad("Only your manual expenses can change status here.");
      await prisma.expense.updateMany({
        where: { id: { in: input.ids }, userId, source: "manual" },
        data: { status: input.status },
      });
    } else if (input.action === "expense-delete") {
      if (!Array.isArray(input.ids) || !input.ids.length || input.ids.length > 100 ||
        !input.ids.every((id) => Number.isSafeInteger(id) && id > 0)) return bad("Invalid expense selection.");
      const ids = [...new Set(input.ids)];
      // Deleting loan-linked expenses here could destroy a separate Money Lent relationship.
      await prisma.$transaction(async (tx) => {
        const where = { id: { in: ids }, userId, source: "manual", status: "trashed" };
        if (await tx.expense.count({ where }) !== ids.length) {
          throw new Error("Some selected expenses were not in your Bin.");
        }
        await tx.expense.deleteMany({ where });
      });
    } else if (input.action === "bank-delete") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Invalid bank ID.");
      const result = await prisma.bankBalance.deleteMany({ where: { id: input.id, userId } });
      if (!result.count) return bad("Bank record not found.", 404);
    } else if (input.action === "fund-delete") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Invalid fund ID.");
      // SavingsFund relations cascade with Prisma's checked database foreign keys.
      // This operation is only available after a specific user confirmation in V2.
      const result = await prisma.savingsFund.deleteMany({ where: { id: input.id, userId } });
      if (!result.count) return bad("Fund record not found.", 404);
    } else if (input.action === "withdrawal-delete") {
      if (!Number.isSafeInteger(input.fundId) || !Number.isSafeInteger(input.withdrawalId) ||
        input.fundId <= 0 || input.withdrawalId <= 0) return bad("Invalid withdrawal.");
      const result = await prisma.fundWithdrawal.deleteMany({
        where: { id: input.withdrawalId, fundId: input.fundId, fund: { userId } },
      });
      if (!result.count) return bad("Withdrawal not found.", 404);
    } else if (input.action === "deposit-delete") {
      if (!Number.isSafeInteger(input.fundId) || !Number.isSafeInteger(input.entryId) ||
        input.fundId <= 0 || input.entryId <= 0) return bad("Invalid deposit.");
      await prisma.$transaction(async (tx) => {
        const entry = await tx.fundEntry.findFirst({
          where: { id: input.entryId, fundId: input.fundId, fund: { userId } },
        });
        if (!entry) throw new Error("Deposit not found.");
        const [income, outgoing] = await Promise.all([
          tx.fundEntry.aggregate({ where: { heldAtId: entry.heldAtId }, _sum: { amount: true } }),
          tx.fundWithdrawal.aggregate({ where: { heldAtId: entry.heldAtId }, _sum: { amount: true } }),
        ]);
        if ((income._sum.amount ?? 0) - entry.amount + 0.001 < (outgoing._sum.amount ?? 0)) {
          throw new Error("Removing this deposit would leave a negative held-at balance.");
        }
        await tx.fundEntry.delete({ where: { id: entry.id } });
      });
    } else if (input.action === "account-rate") {
      if (!Number.isSafeInteger(input.fundId) || input.fundId <= 0 ||
        typeof input.name !== "string" || !input.name.trim() ||
        typeof input.rate !== "string" || input.rate.length > 24 ||
        (input.rate.trim() && !/^\d{1,3}(\.\d{1,4})?$/.test(input.rate.trim()))) {
        return bad("Enter a valid interest rate between 0% and 999.9999%.");
      }
      const result = await prisma.fundHeldAtAccount.updateMany({
        where: { fundId: input.fundId, name: input.name, fund: { userId } },
        data: { rate: input.rate.trim() || null },
      });
      if (!result.count) return bad("Account not found.", 404);
    } else if (input.action === "bank-save") {
      if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 100 ||
        typeof input.amount !== "number" || !Number.isFinite(input.amount) ||
        Math.abs(input.amount * 100 - Math.round(input.amount * 100)) >= 1e-6) {
        return bad("Enter a bank name and valid balance with up to two decimals.");
      }
      if (input.id === null) {
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.bankBalance.create({
            data: { userId, bankName: input.name.trim(), amount: round(input.amount) },
          });
        });
      } else {
        if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Invalid bank.");
        await prisma.$transaction(async (tx) => {
          const current = await tx.bankBalance.findFirst({
            where: { id: input.id as number, userId },
          });
          if (!current) throw new Error("Bank account not found.");
          const name = input.name.trim(), amount = round(input.amount);
          if (name === current.bankName && amount === current.amount) return;
          await tx.bankBalance.update({
            where: { id: current.id },
            data: { bankName: name, amount },
          });
          await tx.bankBalanceEdit.create({ data: {
            bankBalanceId: current.id,
            previousName: current.bankName, previousAmountCentavos: Math.round(current.amount * 100),
            name, amountCentavos: Math.round(amount * 100),
          } });
        });
      }
    } else if (input.action === "fund-save") {
      if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 100 ||
        typeof input.code !== "string" || input.code.length > 30 ||
        typeof input.color !== "string" || !/^#[\da-fA-F]{6}$/.test(input.color) ||
        !moneyOk(input.goal, true) || !moneyOk(input.perMonth, true)) {
        return bad("Enter a fund name and valid nonnegative goal and monthly target.");
      }
      const data = {
        name: input.name.trim(), code: input.code.trim(),
        color: input.color, goal: input.goal, perMonth: input.perMonth,
      };
      if (input.id === null) {
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.savingsFund.create({ data: { userId, ...data } });
        });
      } else {
        if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Invalid fund.");
        const result = await prisma.savingsFund.updateMany({
          where: { id: input.id, userId }, data,
        });
        if (!result.count) return bad("Savings fund not found.", 404);
      }
    } else if (input.action === "deposit") {
      if (!Number.isSafeInteger(input.fundId) || input.fundId <= 0 ||
        !Number.isSafeInteger(input.year) || input.year < 2000 || input.year > 2100 ||
        !Number.isInteger(input.month) || input.month < 1 || input.month > 12 ||
        typeof input.heldAt !== "string" || !input.heldAt.trim() || input.heldAt.length > 100 ||
        !moneyOk(input.amount)) return bad("Enter a held-at account, positive deposit and valid month.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const fund = await tx.savingsFund.findFirst({
          where: { id: input.fundId, userId },
        });
        if (!fund) throw new Error("Savings fund not found.");
        const name = input.heldAt.trim();
        const account = await tx.fundHeldAtAccount.upsert({
          where: { fundId_name: { fundId: fund.id, name } },
          create: { fundId: fund.id, name }, update: {},
        });
        await tx.fundEntry.create({
          data: { fundId: fund.id, year: input.year, month: input.month, amount: input.amount, heldAtId: account.id },
        });
      });
    } else if (input.action === "withdrawal") {
      if (!Number.isSafeInteger(input.fundId) || input.fundId <= 0 ||
        typeof input.heldAt !== "string" || !input.heldAt.trim() ||
        !moneyOk(input.amount) || !dateOk(input.date) ||
        typeof input.note !== "string" || input.note.length > 500) {
        return bad("Choose a valid account, amount, date and note.");
      }
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const fund = await tx.savingsFund.findFirst({
          where: { id: input.fundId, userId },
        });
        if (!fund) throw new Error("Savings fund not found.");
        const account = await tx.fundHeldAtAccount.findFirst({
          where: { fundId: fund.id, name: input.heldAt },
          include: { entries: { select: { amount: true } }, withdrawals: { select: { amount: true } } },
        });
        if (!account) throw new Error("Held-at account not found.");
        const available = round(account.entries.reduce((sum, e) => sum + e.amount, 0) -
          account.withdrawals.reduce((sum, w) => sum + w.amount, 0));
        if (input.amount > available + 0.001) throw new Error("Withdrawal exceeds available holdings.");
        await tx.fundWithdrawal.create({
          data: {
            fundId: fund.id, heldAtId: account.id,
            amount: input.amount, date: new Date(input.date + "T00:00:00Z"),
            note: input.note.trim() || null,
          },
        });
      });
    } else {
      return bad("Unsupported Funds action.");
    }
    return NextResponse.json(await getState(userId), { headers });
  } catch (error) {
    if (needsReceipt && couldBeReceiptRace(error) &&
        await receiptDecision(input, userId) === "replay") {
      return NextResponse.json(await getState(userId), { headers });
    }
    if (error instanceof Error &&
      /^(Savings fund not found|Bank account not found|Held-at account not found|Withdrawal exceeds|Deposit not found|Removing this deposit|Some selected expenses)/.test(error.message)) {
      return bad(error.message);
    }
    return bad("Funds save failed. Reload before retrying.", 503);
  }
}
