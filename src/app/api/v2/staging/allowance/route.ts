import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionPayload } from "@/lib/session";
import { isV2Deployment } from "@/lib/v2-staging-config";
import { claimReceipt, couldBeReceiptRace, receiptDecision } from "@/lib/v2-mutation-receipts";
import type { SalaryForAllowance, AllowanceExpenseDemo } from "@/app/v2-demo/salary-allowance-demo";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const invalid = (error: string, status = 400) =>
  NextResponse.json({ error }, { status, headers });
const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
function isStaging() {
  return isV2Deployment();
}
function validAmount(amount: number) {
  return typeof amount === "number" && Number.isFinite(amount) &&
    amount > 0 && Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-6;
}
async function getAllowance(userId: number) {
  const [salaryRecords, expenses] = await Promise.all([
    prisma.salaryRecord.findMany({
      where: { userId },
      select: {
        status: true, month: true,
        allocations: { select: { category: true, amount: true } },
      },
    }),
    prisma.allowanceExpense.findMany({
      where: { userId }, orderBy: { date: "desc" },
    }),
  ]);
  const salary: SalaryForAllowance[] = salaryRecords.map((record) => ({
    status: record.status,
    month: record.month.toISOString().slice(0, 7),
    allocations: record.allocations,
  }));
  const records: AllowanceExpenseDemo[] = expenses.map((expense) => ({
    id: expense.id, month: `${expense.year}-${String(expense.month).padStart(2, "0")}`,
    name: expense.name, amount: expense.amount,
    date: expense.date.toISOString().slice(0, 10),
    notes: expense.notes ?? "", paymentMethod: expense.paymentMethod as "Physical" | "Online",
    provider: expense.onlineProvider ?? "", exceededSource: expense.exceededSource ?? "",
  }));
  return { salary, expenses: records };
}

export async function GET() {
  if (!isStaging()) return invalid("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return invalid("Session expired. Sign in again.", 401);
  try {
    return NextResponse.json(await getAllowance(session.userId), { headers });
  } catch {
    return invalid("Unable to load Allowance from your account. Try again.", 503);
  }
}

export async function POST(request: NextRequest) {
  if (!isStaging()) return invalid("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return invalid("Session expired. Sign in again before saving.", 401);
  let input: Partial<AllowanceExpenseDemo> & { mutationId?: string };
  try { input = await request.json() as Partial<AllowanceExpenseDemo>; }
  catch { return invalid("Invalid expense."); }
  const month = input.month;
  const date = input.date;
  if (typeof month !== "string" || !monthRegex.test(month) ||
    typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    Number.isNaN(Date.parse(date + "T00:00:00.000Z")) ||
    typeof input.name !== "string" || !input.name.trim() || input.name.length > 120 ||
    !validAmount(input.amount as number) ||
    !["Physical", "Online"].includes(input.paymentMethod ?? "") ||
    typeof input.notes !== "string" || input.notes.length > 500 ||
    typeof input.provider !== "string" || input.provider.length > 100 ||
    typeof input.exceededSource !== "string" || input.exceededSource.length > 500) {
    return invalid("Check the name, date, payment method, and positive expense amount.");
  }
  if (input.paymentMethod === "Online" && !input.provider.trim()) {
    return invalid("Enter an online payment provider.");
  }
  const mutation = { ...input, action: "allowance-expense-create" };
  try {
    const decision = await receiptDecision(mutation, session.userId);
    if (decision === "missing") return invalid("Reload this page before saving a financial change.", 409);
    if (decision === "conflict") return invalid("This save identifier belongs to another request.", 409);
    if (decision === "replay") {
      return NextResponse.json(await getAllowance(session.userId), { headers });
    }
    // Read the current Salary pool and spending *inside* the same transaction
    // as the expense. Concurrent submissions cannot bypass the overspend rule.
    await prisma.$transaction(async (tx) => {
      await claimReceipt(tx, mutation, session.userId);
      const salaryRecords = await tx.salaryRecord.findMany({
        where: { userId: session.userId, status: "active" },
        select: { month: true, allocations: { select: { category: true, amount: true } } },
      });
      const pool = salaryRecords.filter((row) => row.month.toISOString().slice(0, 7) === month)
        .flatMap((row) => row.allocations)
        .filter((allocation) => allocation.category === "Allowance")
        .reduce((sum, allocation) => sum + allocation.amount, 0);
      if (pool <= 0) throw new Error("This month has no active Salary allowance. Allocate income in Salary first.");
      const totals = await tx.allowanceExpense.aggregate({
        where: { userId: session.userId, year: Number(month.slice(0, 4)), month: Number(month.slice(5)) },
        _sum: { amount: true },
      });
      const spent = totals._sum.amount ?? 0;
      if (spent + input.amount! > pool + 0.001 && !input.exceededSource!.trim()) {
        throw new Error("Explain where the spending above your allowance budget comes from.");
      }
      await tx.allowanceExpense.create({
        data: {
          userId: session.userId, year: Number(month.slice(0, 4)),
          month: Number(month.slice(5)), name: input.name!.trim(),
          amount: Math.round(input.amount! * 100) / 100,
          date: new Date(date + "T00:00:00.000Z"),
          paymentMethod: input.paymentMethod!,
          onlineProvider: input.paymentMethod === "Online" ? input.provider!.trim() : null,
          notes: input.notes!.trim() || null,
          exceededSource: spent + input.amount! > pool + 0.001 ? input.exceededSource!.trim() : null,
        },
      });
    });
    return NextResponse.json(await getAllowance(session.userId), { headers });
  } catch (error) {
    if (couldBeReceiptRace(error) &&
        await receiptDecision(mutation, session.userId) === "replay") {
      return NextResponse.json(await getAllowance(session.userId), { headers });
    }
    if (error instanceof Error &&
      /^(This month has no active Salary allowance|Explain where the spending above)/.test(error.message)) {
      return invalid(error.message);
    }
    return invalid("Unable to save Allowance in your account. Reload before retrying.", 503);
  }
}
// Permanent deletion is a user-invoked V2 feature, not an automated staging test.
// The request is restricted to an owned record; no bulk deletion is supported.
export async function DELETE(request: NextRequest) {
  if (!isStaging()) return invalid("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return invalid("Session expired. Sign in again.", 401);
  let id: unknown;
  try { ({ id } = await request.json()); }
  catch { return invalid("Invalid expense."); }
  if (!Number.isSafeInteger(id) || (id as number) <= 0) return invalid("Invalid expense ID.");
  try {
    const result = await prisma.allowanceExpense.deleteMany({
      where: { id: id as number, userId: session.userId },
    });
    if (!result.count) return invalid("Expense was not found in your account.", 404);
    return NextResponse.json(await getAllowance(session.userId), { headers });
  } catch {
    return invalid("Unable to delete the selected expense. Reload before retrying.", 503);
  }
}
