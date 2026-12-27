import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionPayload } from "@/lib/session";
import { isV2Deployment } from "@/lib/v2-staging-config";
import { balanceAfterTransactionDeletion, consolidationAmounts } from "@/lib/v2-loan-parity";
import { scheduleStartAfterEdit, validateLoanEdit } from "@/app/v2-demo/loan-edit";
import { claimReceipt, couldBeReceiptRace, receiptDecision } from "@/lib/v2-mutation-receipts";
import {
  applyDemoOperation, nextMonthlyPaymentDate, roundMoney, type DemoOperation, type Loan, type LoanKind, type PaymentFrequency,
} from "@/app/v2-demo/loan-demo-math";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const staging = () => isV2Deployment();
const isConsolidationMarker = (t: { type: string; amount: number; notes: string | null }) =>
  t.type === "additional_principal" && t.amount === 0 &&
  t.notes?.startsWith("__consolidation__") === true;
const moneyOk = (x: unknown) => typeof x === "number" && Number.isFinite(x) &&
  x > 0 && Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;
function dateOk(date: unknown): date is string {
  return typeof date === "string" && datePattern.test(date) &&
    !Number.isNaN(Date.parse(date + "T00:00:00Z")) &&
    new Date(date + "T00:00:00Z").toISOString().slice(0, 10) === date;
}
async function listLoans(userId: number): Promise<Loan[]> {
  const records = await prisma.loan.findMany({
    where: { userId },
    include: { transactions: { orderBy: { transactionDate: "desc" } } },
    orderBy: { createdAt: "desc" },
  });
  return records.map((loan) => {
    const advances = loan.transactions.filter((t) => t.type === "additional_principal")
      .reduce((sum, t) => sum + t.amount, 0);
    const marker = loan.transactions.find((t) => isConsolidationMarker(t));
    let canUnconsolidate = false;
    if (marker?.notes) {
      try {
        const payload = JSON.parse(marker.notes.slice("__consolidation__".length)) as {
          txs: Record<string, number[]>;
        };
        const originals = new Set(Object.values(payload.txs).flat());
        canUnconsolidate = loan.transactions.every((t) => t.id === marker.id || originals.has(t.id));
      } catch {
        // Malformed legacy markers stay visible as consolidated but not reversible.
      }
    }
    return {
      consolidated: Boolean(marker), canUnconsolidate,
      id: loan.id, name: loan.name, middleman: loan.middleman ?? undefined,
      type: loan.loanType as LoanKind,
      status: loan.status as Loan["status"],
      initialPrincipal: roundMoney(loan.principal - advances),
      principal: loan.principal,
      balance: loan.remainingBalance,
      interestRate: loan.interestRate,
      paymentFrequency: loan.paymentFrequency as PaymentFrequency,
      interestScheduleStart: loan.interestScheduleStart?.toISOString().slice(0, 10),
      interestEarned: roundMoney(loan.transactions.filter((t) => t.type === "interest_payment")
        .reduce((sum, t) => sum + t.amount, 0)),
      fromBalance: loan.fromBalance,
      issued: loan.createdAt.toISOString().slice(0, 10),
      due: loan.paymentFrequency === "semi_monthly" ? undefined : nextMonthlyPaymentDate(loan.createdAt.toISOString().slice(0, 10),
        loan.transactions.map((t) => ({ date: t.transactionDate.toISOString().slice(0, 10), type: t.type as Loan["entries"][number]["type"] }))),
      entries: loan.transactions.filter((t) => t.id !== marker?.id).map((t) => ({
        id: t.id, date: t.transactionDate.toISOString().slice(0, 10),
        type: t.type as Loan["entries"][number]["type"],
        amount: t.amount, notes: t.notes ?? undefined,
      })),
    };
  });
}
export async function GET() {
  if (!staging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again.", 401);
  try {
    return NextResponse.json({ loans: await listLoans(session.userId) }, { headers });
  } catch {
    return bad("Money Lent records could not be loaded.", 503);
  }
}
type Input =
  | { action: "create"; name: string; principal: number; interestRate: number; paymentFrequency: PaymentFrequency; type: LoanKind; middleman: string; issued: string; fromBalance: boolean }
  | { action: "payment-frequency"; id: number; paymentFrequency: PaymentFrequency }
  | { action: "edit"; id: number; name: string; middleman: string; paymentFrequency: PaymentFrequency }
  | { action: "toggle-funds-link"; id: number }
  | { action: "delete"; id: number }
  | { action: "operation"; id: number; operation: DemoOperation }
  | { action: "status"; id: number; status: Loan["status"] }
  | { action: "change-type"; id: number; loanType: LoanKind }
  | { action: "delete-transaction"; id: number; transactionId: number }
  | { action: "consolidate"; ids: number[]; name: string; interestRate: number }
  | { action: "unconsolidate"; id: number };

export async function POST(request: NextRequest) {
  if (!staging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again before saving.", 401);
  let input: Input & { mutationId?: string };
  try { input = await request.json() as Input; }
  catch { return bad("Invalid loan request."); }
  if (!input || typeof input.action !== "string") return bad("Invalid loan request.");
  const userId = session.userId;
  try {
    const decision = await receiptDecision(input, userId);
    if (decision === "missing") return bad("Reload this page before saving a financial change.", 409);
    if (decision === "conflict") return bad("This save identifier belongs to another request.", 409);
    if (decision === "replay") {
      return NextResponse.json({ loans: await listLoans(userId) }, { headers });
    }
    if (input.action === "create") {
      if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 100 ||
        input.name.trim().startsWith("[Consolidated] ") ||
        !moneyOk(input.principal) ||
        typeof input.interestRate !== "number" || !Number.isFinite(input.interestRate) ||
        input.interestRate < 0 || input.interestRate > 100 ||
        !["monthly", "semi_monthly"].includes(input.paymentFrequency) ||
        !["to_self", "to_others"].includes(input.type) ||
        typeof input.middleman !== "string" || input.middleman.length > 100 ||
        !dateOk(input.issued) || typeof input.fromBalance !== "boolean")
        return bad("Enter a name, positive principal, valid rate, date, and From Balance option.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.create({
          data: {
            userId, name: input.name.trim(), middleman: input.middleman.trim() || null,
            loanType: input.type, principal: roundMoney(input.principal),
            remainingBalance: roundMoney(input.principal), interestRate: input.interestRate,
            paymentFrequency: input.paymentFrequency,
            interestScheduleStart: input.paymentFrequency === "semi_monthly" ? new Date(input.issued + "T00:00:00Z") : null,
            fromBalance: input.fromBalance, createdAt: new Date(input.issued + "T00:00:00Z"),
          },
        });
        if (input.fromBalance) {
          await tx.expense.create({ data: {
            userId, loanId: loan.id, source: "loan", name: loan.name,
            amount: loan.remainingBalance, principalAmount: loan.principal,
            date: loan.createdAt,
          } });
        }
      });
    } else if (input.action === "edit") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Select a valid loan to edit.");
      const changes = validateLoanEdit(input);
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({ where: { id: input.id, userId, status: "active" } });
        if (!loan || loan.name.startsWith("[Consolidated] ")) {
          throw new Error("Only active, non-consolidated loans can be edited.");
        }
        const effectiveDate = scheduleStartAfterEdit(
          loan.paymentFrequency as PaymentFrequency,
          loan.interestScheduleStart?.toISOString().slice(0, 10),
          changes.paymentFrequency,
          new Date().toISOString().slice(0, 10),
        );
        await tx.loan.update({ where: { id: loan.id }, data: {
          name: changes.name,
          middleman: changes.middleman || null,
          paymentFrequency: changes.paymentFrequency,
          interestScheduleStart: effectiveDate ? new Date(effectiveDate + "T00:00:00Z") : null,
        } });
        // Funds displays a loan-linked expense under the same borrower/loan name.
        await tx.expense.updateMany({
          where: { userId, loanId: loan.id, source: "loan" },
          data: { name: changes.name },
        });
      });
    } else if (input.action === "payment-frequency") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0 ||
          !["monthly", "semi_monthly"].includes(input.paymentFrequency)) return bad("Select a valid payment frequency.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({ where: { id: input.id, userId, status: "active" } });
        if (!loan || loan.name.startsWith("[Consolidated] ")) throw new Error("Only active loans can change payment frequency.");
        if (loan.paymentFrequency === input.paymentFrequency) return;
        await tx.loan.update({ where: { id: loan.id }, data: {
          paymentFrequency: input.paymentFrequency,
          interestScheduleStart: input.paymentFrequency === "semi_monthly" ? new Date(new Date().toISOString().slice(0, 10) + "T00:00:00Z") : null,
        } });
      });
    } else if (input.action === "delete") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Invalid loan ID.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({
          where: { id: input.id, userId, status: "trashed" },
        });
        if (!loan) throw new Error("Only a loan in your Bin can be permanently deleted.");
        if (loan.name.startsWith("[Consolidated] ")) throw new Error("Unconsolidate the grouped loan before deleting original source loans.");
        await tx.expense.deleteMany({ where: { userId, loanId: loan.id, source: "loan" } });
        await tx.loan.delete({ where: { id: loan.id } });
      });
    } else if (input.action === "toggle-funds-link") {
      if (!Number.isSafeInteger(input.id) || input.id < 1) return bad("Invalid loan ID.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({ where: { id: input.id, userId } });
        if (!loan) throw new Error("Loan not found.");
        const fromBalance = !loan.fromBalance;
        await tx.loan.update({ where: { id: loan.id }, data: { fromBalance } });
        if (fromBalance) {
          const existing = await tx.expense.findFirst({
            where: { userId, loanId: loan.id, source: "loan" },
          });
          const data = {
            amount: loan.remainingBalance,
            principalAmount: loan.principal,
            status: loan.status === "active" && loan.remainingBalance > 0 ? "active"
              : loan.status === "trashed" ? "trashed" : "archived",
          };
          if (existing) await tx.expense.update({ where: { id: existing.id }, data });
          else await tx.expense.create({
            data: { userId, loanId: loan.id, source: "loan", name: loan.name, date: loan.createdAt, ...data },
          });
        } else {
          await tx.expense.deleteMany({ where: { userId, loanId: loan.id, source: "loan" } });
        }
      });
    } else if (input.action === "operation") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0 ||
        !input.operation || !["payment", "advance"].includes(input.operation.kind)) {
        return bad("Invalid loan or transaction.");
      }
      const operation = input.operation;
      if (!dateOk(operation.date) || operation.notes?.startsWith("__consolidation__") ||
          typeof operation.notes !== "string" && operation.notes !== undefined ||
        (operation.notes?.length ?? 0) > 500) return bad("Choose a valid transaction date and notes.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const item = await tx.loan.findFirst({ where: { id: input.id, userId } });
        if (!item) throw new Error("Loan not found.");
        const loan: Loan = {
          id: item.id, name: item.name, type: item.loanType as LoanKind,
          status: item.status as Loan["status"], principal: item.principal, initialPrincipal: item.principal,
          balance: item.remainingBalance, interestRate: item.interestRate, interestEarned: 0,
          fromBalance: item.fromBalance, issued: item.createdAt.toISOString().slice(0, 10), entries: [],
        };
        const result = applyDemoOperation(loan, operation);
        const transactions = operation.kind === "advance"
          ? [{ type: "additional_principal", amount: operation.amount }]
          : [
              ...(operation.principal > 0 ? [{ type: "principal_payment", amount: operation.principal }] : []),
              ...(operation.interest > 0 ? [{ type: "interest_payment", amount: operation.interest }] : []),
            ];
        for (const transaction of transactions) {
          await tx.transaction.create({
            data: {
              loanId: item.id, type: transaction.type,
              amount: transaction.amount,
              transactionDate: new Date(operation.date + "T00:00:00Z"),
              notes: operation.notes?.trim() || null,
            },
          });
        }
        await tx.loan.update({
          where: { id: item.id },
          data: { principal: result.principal, remainingBalance: result.balance },
        });
        if (item.fromBalance) {
          const existing = await tx.expense.findFirst({
            where: { userId, loanId: item.id, source: "loan" },
          });
          const data = {
            amount: result.balance, principalAmount: result.principal,
            status: result.balance > 0 ? "active" : "archived",
          };
          if (existing) await tx.expense.update({ where: { id: existing.id }, data });
          else await tx.expense.create({
            data: { userId, loanId: item.id, source: "loan", name: item.name, ...data },
          });
        }
      });
    } else if (input.action === "change-type") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0 ||
          !["to_self", "to_others"].includes(input.loanType))
        return bad("Select a valid loan and loan type.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({ where: { id: input.id, userId, status: "active" } });
        if (!loan) throw new Error("Only active owned loans can change type.");
        if (loan.loanType === "to_self" && input.loanType === "to_others" &&
            await tx.salaryAllocation.count({ where: { loanId: loan.id } })) {
          throw new Error("Remove linked Salary repayments before changing this loan to Others.");
        }
        await tx.loan.update({ where: { id: loan.id }, data: { loanType: input.loanType } });
      });
    } else if (input.action === "delete-transaction") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0 ||
          !Number.isSafeInteger(input.transactionId) || input.transactionId <= 0)
        return bad("Choose a valid loan transaction.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({
          where: { id: input.id, userId, status: "active" },
          include: { transactions: true },
        });
        if (!loan) throw new Error("Only active owned loans can change transactions.");
        const transaction = loan.transactions.find((t) => t.id === input.transactionId);
        if (!transaction || isConsolidationMarker(transaction)) {
          throw new Error("Transaction not found or protected.");
        }
        if (await tx.salaryAllocation.count({
          where: { OR: [{ loanTransactionId: transaction.id }, { loanId: loan.id, loanTransactionId: transaction.id }] },
        })) {
          throw new Error("This payment belongs to a Salary allocation. Remove the Salary allocation instead.");
        }
        const marker = loan.transactions.find((t) => isConsolidationMarker(t));
        if (marker?.notes) {
          // Original source transactions must remain intact for unconsolidation.
          const payload = JSON.parse(marker.notes.slice("__consolidation__".length)) as { txs: Record<string, number[]> };
          if (Object.values(payload.txs).some((ids) => ids.includes(transaction.id))) {
            throw new Error("This source payment is protected by loan consolidation.");
          }
        }
        const corrected = balanceAfterTransactionDeletion({
          principal: loan.principal, remainingBalance: loan.remainingBalance,
        }, transaction);
        await tx.transaction.delete({ where: { id: transaction.id } });
        await tx.loan.update({ where: { id: loan.id }, data: {
          principal: corrected.principal, remainingBalance: corrected.remainingBalance,
        } });
        if (loan.fromBalance) {
          await tx.expense.updateMany({ where: { userId, loanId: loan.id, source: "loan" }, data: {
            amount: corrected.remainingBalance, principalAmount: corrected.principal,
            status: corrected.remainingBalance > 0 ? "active" : "archived",
          } });
        }
      });
    } else if (input.action === "consolidate") {
      if (!Array.isArray(input.ids) || input.ids.length < 2 || input.ids.length > 20 ||
          input.ids.some((id) => !Number.isSafeInteger(id) || id < 1) ||
          new Set(input.ids).size !== input.ids.length ||
          typeof input.name !== "string" || !input.name.trim() || input.name.length > 120 ||
          typeof input.interestRate !== "number" || !Number.isFinite(input.interestRate) ||
          input.interestRate < 0 || input.interestRate > 100)
        return bad("Choose 2–20 distinct loans, a name and a valid monthly interest rate.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loans = await tx.loan.findMany({
          where: { id: { in: input.ids }, userId }, include: { transactions: true },
        });
        if (loans.length !== input.ids.length) throw new Error("One or more loans were not found.");
        const totals = consolidationAmounts(loans);
        if (loans.some((loan) => loan.paymentFrequency === "semi_monthly"))
          throw new Error("Set semi-monthly loans to Monthly before consolidating.");
        if (loans.some((loan) => loan.transactions.some((t) => isConsolidationMarker(t))))
          throw new Error("Unconsolidate existing grouped loans before consolidating them again.");
        if (await tx.salaryAllocation.count({ where: { loanId: { in: input.ids } } }))
          throw new Error("Loans with Salary-linked allocations cannot be consolidated safely.");
        const txs = Object.fromEntries(loans.map((loan) => [
          String(loan.id), loan.transactions.map((t) => t.id),
        ]));
        const createdAt = new Date(Math.min(...loans.map((loan) => loan.createdAt.getTime())));
        const middlemen = new Set(loans.map((loan) => loan.middleman ?? null));
        const name = input.name.trim();
        const result = await tx.loan.create({ data: {
          userId, name, loanType: totals.loanType, interestRate: input.interestRate,
          principal: totals.principal, remainingBalance: totals.remainingBalance,
          fromBalance: totals.fromBalance, createdAt,
          middleman: middlemen.size === 1 ? loans[0].middleman : null,
        } });
        await tx.transaction.updateMany({ where: { loanId: { in: input.ids } }, data: { loanId: result.id } });
        await tx.transaction.create({ data: {
          loanId: result.id, type: "additional_principal", amount: 0,
          notes: "__consolidation__" + JSON.stringify({
            txs, fromPrincipal: totals.fromPrincipal, fromRemaining: totals.fromRemaining,
          }),
        } });
        for (const loan of loans) {
          await tx.loan.update({ where: { id: loan.id }, data: {
            status: "archived", name: "[Consolidated] " + loan.name,
          } });
        }
        await tx.expense.updateMany({ where: { userId, loanId: { in: input.ids }, source: "loan" },
          data: { status: "archived" } });
        if (totals.fromBalance) {
          // One active Funds expense represents only the sum of originally
          // funded principal, never the unrelated portion or interest.
          await tx.expense.create({ data: {
            userId, loanId: result.id, source: "loan", name,
            principalAmount: totals.fromPrincipal, amount: totals.fromRemaining,
            date: createdAt, status: totals.fromRemaining > 0 ? "active" : "archived",
          } });
        }
      });
    } else if (input.action === "unconsolidate") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0) return bad("Select a valid grouped loan.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({
          where: { id: input.id, userId, status: "active" }, include: { transactions: true },
        });
        if (!loan) throw new Error("Only an active owned consolidated loan can be restored.");
        const marker = loan.transactions.find((t) => isConsolidationMarker(t));
        if (!marker?.notes) throw new Error("This loan has no consolidation history.");
        const payload = JSON.parse(marker.notes.slice("__consolidation__".length)) as {
          txs: Record<string, number[]>;
        };
        const sourceIds = Object.keys(payload.txs).map(Number);
        if (sourceIds.length < 2 || sourceIds.some((id) => !Number.isSafeInteger(id) || id <= 0))
          throw new Error("Consolidation history is invalid.");
        const originals = new Set(Object.values(payload.txs).flat());
        if (loan.transactions.some((t) => t.id !== marker.id && !originals.has(t.id)))
          throw new Error("Remove new payments from the grouped loan before unconsolidating.");
        if (await tx.salaryAllocation.count({ where: {
          loanId: { in: [loan.id, ...sourceIds] },
        } }))
          throw new Error("Remove Salary allocations linked to this loan group first.");
        const sources = await tx.loan.findMany({ where: { id: { in: sourceIds }, userId } });
        if (sources.length !== sourceIds.length || sources.some((l) => l.status !== "archived" ||
            !l.name.startsWith("[Consolidated] ")))
          throw new Error("Original loans have changed; automatic restoration is unsafe.");
        for (const source of sources) {
          const ids = payload.txs[String(source.id)] ?? [];
          if (ids.length) await tx.transaction.updateMany({
            where: { loanId: loan.id, id: { in: ids } }, data: { loanId: source.id },
          });
          const restoredName = source.name.slice("[Consolidated] ".length);
          await tx.loan.update({ where: { id: source.id }, data: {
            status: "active", name: restoredName,
          } });
          if (source.fromBalance) {
            const data = {
              status: source.remainingBalance > 0 ? "active" : "archived",
              amount: source.remainingBalance, principalAmount: source.principal,
            };
            const existing = await tx.expense.findFirst({
              where: { userId, loanId: source.id, source: "loan" },
              select: { id: true },
            });
            if (existing) await tx.expense.update({ where: { id: existing.id }, data });
            else await tx.expense.create({ data: {
              userId, loanId: source.id, source: "loan", name: restoredName, date: source.createdAt, ...data,
            } });
          }
        }
        await tx.expense.deleteMany({ where: { userId, loanId: loan.id, source: "loan" } });
        await tx.transaction.delete({ where: { id: marker.id } });
        await tx.loan.delete({ where: { id: loan.id } });
      });
    } else if (input.action === "status") {
      if (!Number.isSafeInteger(input.id) || input.id <= 0 ||
        !["active", "archived", "trashed", "completed"].includes(input.status)) return bad("Invalid loan status.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const loan = await tx.loan.findFirst({ where: { id: input.id, userId } });
        if (!loan) throw new Error("Loan not found.");
        if (loan.name.startsWith("[Consolidated] "))
          throw new Error("Unconsolidate the grouped loan before changing source loan status.");
        if (input.status === "completed" && Math.abs(loan.remainingBalance) > 0.000001) {
          throw new Error("A loan can only be completed with zero remaining principal.");
        }
        await tx.loan.update({
          where: { id: loan.id },
          data: {
            status: input.status,
            completedAt: input.status === "completed" ? new Date() : null,
          },
        });
        await tx.expense.updateMany({
          where: { userId, loanId: loan.id, source: "loan" },
          data: { status: input.status === "active"
            ? loan.remainingBalance > 0 ? "active" : "archived"
            : input.status === "trashed" ? "trashed" : "archived" },
        });
      });
    } else {
      return bad("Unsupported action. Permanent deletion is disabled.");
    }
    return NextResponse.json({ loans: await listLoans(userId) }, { headers });
  } catch (error) {
    if (couldBeReceiptRace(error) && await receiptDecision(input, userId) === "replay") {
      return NextResponse.json({ loans: await listLoans(userId) }, { headers });
    }
    if (error instanceof Error && /^(Loan not found|Only a loan in your Bin|Only active|Choose a valid|Select |Enter a|Principal payment|A loan can only|Transaction not found|This payment belongs|This source payment|Cannot delete|Invalid recorded|This transaction|One or more loans|Loans must|Unconsolidate|Remove |This loan has|Consolidation history|Original loans have|Loan[s]? with Salary-linked|Set semi-monthly)/.test(error.message)) {
      return bad(error.message);
    }
    return bad("Loan save failed. Reload your records before retrying.", 503);
  }
}
