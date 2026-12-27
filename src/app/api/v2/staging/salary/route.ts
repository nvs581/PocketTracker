import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionPayload } from "@/lib/session";
import { isV2Deployment } from "@/lib/v2-staging-config";
import { claimReceipt, couldBeReceiptRace, receiptDecision } from "@/lib/v2-mutation-receipts";
import { recurringAllocationCategory, visibleSalaryAllocationCategory } from "@/lib/v2-salary-allocation-categories";
import { recurringDefaultAllocationAmount } from "@/lib/v2-semi-monthly-defaults";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers });
const staging = () => isV2Deployment();
const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const validMoney = (n: unknown) => typeof n === "number" && Number.isFinite(n) &&
  n > 0 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const dateValid = (d: unknown): d is string =>
  typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) &&
  !Number.isNaN(Date.parse(d + "T00:00:00Z")) &&
  new Date(d + "T00:00:00Z").toISOString().slice(0, 10) === d;
function dtoDate(d: Date) { return d.toISOString().slice(0, 10); }
const validDeduction = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 &&
  Number.isSafeInteger(Math.round(n * 100)) &&
  Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
const toCentavos = (amount: number) => Math.round(amount * 100);


type SalaryKind = "all" | "employed" | "freelance";
type SalaryGate = "both" | "employed" | "freelance";
type DefaultDefinition = {
  id: number; name: string; category: "Savings" | "Internet" | "Electricity" | "Others";
  amount: number; salaryType: SalaryKind; section: "bills" | "goals";
  subtype: string; paymentMethod: "Physical" | "Online";
  subscribedAt?: string; salaryTypeOverride: SalaryGate | null;
  splitForSemiMonthly: boolean;
};
const DEFAULT_RECURRING = {
  freelanceSalaryType: "both" as SalaryGate,
  billsSalaryType: "both" as SalaryGate,
  savingsSalaryType: "both" as SalaryGate,
  freelanceSss: 0, freelancePhilhealth: 0, freelancePagibig: 0,
  freelanceTaxType: "8_percent", freelanceTaxAmount: 0,
  freelanceTaxDeclaredSalary: 0, freelancePaymentMethod: "Physical",
};
const BILL_CATEGORIES = ["subscription", "electricity", "water", "gas", "internet", "insurance", "other"];
const GOAL_CATEGORIES = ["insurance", "hmo", "emergency", "education", "investment", "other"];
const validGate = (value: unknown): value is SalaryGate =>
  value === "both" || value === "employed" || value === "freelance";
const applicable = (gate: SalaryGate, kind: string) => gate === "both" || gate === kind;
const dtoGate = (gate: SalaryGate): SalaryKind => gate === "both" ? "all" : gate;

async function getRecurring(userId: number) {
  return (await prisma.salaryRecurringConfig.findUnique({ where: { userId } })) ?? {
    userId, ...DEFAULT_RECURRING,
  };
}
async function getDefaults(userId: number): Promise<DefaultDefinition[]> {
  const [subscriptions, goals, config] = await Promise.all([
    prisma.subscriptionDefault.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    prisma.savingsGoal.findMany({ where: { userId }, orderBy: { createdAt: "asc" } }),
    getRecurring(userId),
  ]);
  const gate = (override: string | null, group: string): SalaryGate =>
    validGate(override) ? override : validGate(group) ? group : "both";
  return [
    ...subscriptions.map((row): DefaultDefinition => ({
      id: row.id * 2, name: row.name,
      category: recurringAllocationCategory("bills", row.category),
      amount: row.amount, salaryType: dtoGate(gate(row.salaryTypeOverride, config.billsSalaryType)),
      section: "bills", subtype: row.category,
      paymentMethod: row.paymentMethod === "Online" ? "Online" : "Physical",
      subscribedAt: dtoDate(row.subscribedAt),
      salaryTypeOverride: validGate(row.salaryTypeOverride) ? row.salaryTypeOverride : null,
      splitForSemiMonthly: row.splitForSemiMonthly,
    })),
    ...goals.map((row): DefaultDefinition => ({
      id: row.id * 2 + 1, name: row.name,
      category: recurringAllocationCategory("goals", row.category), amount: row.amount,
      salaryType: dtoGate(gate(row.salaryTypeOverride, config.savingsSalaryType)),
      section: "goals", subtype: row.category,
      paymentMethod: row.paymentMethod === "Online" ? "Online" : "Physical",
      salaryTypeOverride: validGate(row.salaryTypeOverride) ? row.salaryTypeOverride : null,
      splitForSemiMonthly: row.splitForSemiMonthly,
    })),
  ];
}
async function getSnapshot(userId: number) {
  const [records, defaults, filed, budgetSources, recurring] = await Promise.all([prisma.salaryRecord.findMany({
    where: { userId }, orderBy: { dateReceived: "desc" },
    include: { allocations: { orderBy: { date: "desc" } } },
  }), getDefaults(userId),
    prisma.salaryFiledYear.findMany({ where: { userId }, select: { year: true } }),
    prisma.incomeSource.findMany({
      where: { userId }, orderBy: { order: "asc" },
      include: { splits: true, categories: true },
    }),
    getRecurring(userId),
  ]);
  return {
    records: records.map((r) => ({
      id: r.id, type: r.salaryType, amount: r.amount,
      month: r.month.toISOString().slice(0, 7), frequency: r.frequency,
      period: r.period ?? "first", dateReceived: dtoDate(r.dateReceived),
      notes: r.notes ?? "", status: r.status,
      sss: (r.sssCentavos ?? 0) / 100,
      philhealth: (r.philhealthCentavos ?? 0) / 100,
      pagibig: (r.pagibigCentavos ?? 0) / 100,
      tax: (r.taxCentavos ?? 0) / 100,
      allocations: r.allocations.map((a) => ({
        id: a.id, category: visibleSalaryAllocationCategory({
          category: a.category, destination: a.destination ?? "", notes: a.notes ?? "",
        }, defaults), amount: a.amount,
        destination: a.destination || (a.notes === "Freelance Defaults" ? a.category : ""), paymentMethod: a.paymentMethod,
        provider: a.onlineProvider ?? "", date: dtoDate(a.date),
        notes: a.notes ?? "", loanId: a.loanId ?? undefined,
      })),
    })),
    defaults, recurring,
    // Preserve every legacy income source; V2 no longer hides multi-split or
    // custom-category budgets. No data conversion or backfill is required.
    sources: budgetSources.map((s) => ({
      id: s.id, name: s.name,
      amount: s.splits.reduce((sum, split) => sum + split.amount, 0),
      mode: s.categories[0]?.mode === "fixed" ? "fixed" : "percent",
      savings: s.categories.find((cat) => cat.name.toLowerCase() === "savings")?.value ?? 0,
      bills: s.categories.find((cat) => cat.name.toLowerCase() === "bills")?.value ?? 0,
      allowance: s.categories.find((cat) => cat.name.toLowerCase() === "allowance")?.value ?? 0,
      splits: s.splits.map((split) => ({
        id: split.id, label: split.label, amount: split.amount,
      })),
      categories: s.categories.map((category) => ({
        id: category.id, name: category.name, mode: category.mode,
        value: category.value, cutoffSplitCount: category.cutoffSplitCount, hex: category.hex,
      })),
    })),
    filedYears: filed.map((r) => r.year),
  };
}

type RecordInput = {
  id: number; type: string; amount: number; month: string;
  frequency: string; period: string; dateReceived: string; notes: string;
  sss: number; philhealth: number; pagibig: number; tax: number;
};
type AllocationInput = {
  category: string; amount: number; destination: string; paymentMethod: string;
  provider: string; date: string; notes: string; loanId?: number;
};
type DefaultInput = {
  name: string; category: string; amount: number; salaryType: string;
  section?: "bills" | "goals"; subtype?: string;
  paymentMethod?: "Physical" | "Online"; subscribedAt?: string;
  salaryTypeOverride?: SalaryGate | null;
  splitForSemiMonthly?: boolean;
};
type RecurringInput = Omit<typeof DEFAULT_RECURRING, never>;
function validRecurring(input: RecurringInput): boolean {
  if (!input || !validGate(input.freelanceSalaryType) ||
    !validGate(input.billsSalaryType) || !validGate(input.savingsSalaryType) ||
    !["8_percent", "graduated", "fixed"].includes(input.freelanceTaxType) ||
    !["Physical", "Online"].includes(input.freelancePaymentMethod)) return false;
  return [input.freelanceSss, input.freelancePhilhealth, input.freelancePagibig,
    input.freelanceTaxAmount, input.freelanceTaxDeclaredSalary].every(validDeduction);
}
function validDefault(d: DefaultInput): boolean {
  return Boolean(d && typeof d.name === "string" && d.name.trim() &&
    d.name.length <= 120 && validMoney(d.amount) &&
    (d.salaryType === "all" || d.salaryType === "employed" || d.salaryType === "freelance") &&
    ["Physical", "Online"].includes(d.paymentMethod ?? "Physical") &&
    (d.salaryTypeOverride == null || validGate(d.salaryTypeOverride)) &&
    (d.splitForSemiMonthly === undefined || typeof d.splitForSemiMonthly === "boolean") &&
    ((d.section ?? (d.category === "Savings" ? "goals" : "bills")) === "goals"
      ? GOAL_CATEGORIES.includes(d.subtype ?? "other")
      : BILL_CATEGORIES.includes(d.subtype ?? (d.category === "Internet" ? "internet" :
          d.category === "Electricity" ? "electricity" : "other"))) &&
    (!d.subscribedAt || dateValid(d.subscribedAt)));
}
function defaultData(d: DefaultInput) {
  const section = d.section ?? (d.category === "Savings" ? "goals" : "bills");
  const subtype = d.subtype ?? (d.category === "Internet" ? "internet" :
    d.category === "Electricity" ? "electricity" : "other");
  const salaryTypeOverride = d.salaryTypeOverride === undefined
    ? (d.salaryType === "all" ? "both" : d.salaryType)
    : d.salaryTypeOverride;
  return { section, subtype, salaryTypeOverride, paymentMethod: d.paymentMethod ?? "Physical" };
}
type Action =
  | { action: "default-create"; value: DefaultInput }
  | { action: "default-delete"; id: number }
  | { action: "default-update"; id: number; value: DefaultInput }
  | { action: "recurring-update"; value: RecurringInput }
  | { action: "record"; record: RecordInput }
  | { action: "allocation"; recordId: number; allocation: AllocationInput }
  | { action: "record-status"; recordId: number; status: string }
  | { action: "allocation-delete"; allocationId: number }
  | { action: "record-delete"; recordId: number }
  | { action: "filing-year"; year: number; filed: boolean }
  | { action: "budget-create"; source: {
      name: string; amount: number; savings: number; bills: number;
      allowance: number; mode?: "percent" | "fixed";
    } }
  | { action: "budget-delete"; sourceId: number }
  | { action: "budget-source-rename"; sourceId: number; name: string }
  | { action: "budget-split-create"; sourceId: number; label: string; amount: number }
  | { action: "budget-split-update"; splitId: number; label: string; amount: number }
  | { action: "budget-split-delete"; splitId: number }
  | { action: "budget-category-create"; sourceId: number; name: string; value: number;
      mode: "percent" | "fixed"; cutoffSplitCount: number }
  | { action: "budget-category-update"; categoryId: number; name: string; value: number;
      mode: "percent" | "fixed"; cutoffSplitCount: number }
  | { action: "budget-category-delete"; categoryId: number };

export async function GET() {
  if (!staging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again.", 401);
  try { return NextResponse.json(await getSnapshot(session.userId), { headers }); }
  catch { return bad("Salary records could not be loaded.", 503); }
}
export async function POST(request: NextRequest) {
  if (!staging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again before saving.", 401);
  let input: Action & { mutationId?: string };
  try { input = await request.json() as Action; }
  catch { return bad("Invalid Salary request."); }
  if (!input || typeof input.action !== "string") return bad("Invalid Salary request.");
  const userId = session.userId;
  const needsReceipt =
    (input.action === "record" && input.record?.id === 0) ||
    ["allocation", "allocation-delete", "record-delete", "default-create",
      "budget-create", "budget-split-create", "budget-category-create"].includes(input.action);
  try {
    if (needsReceipt) {
      const decision = await receiptDecision(input, userId);
      if (decision === "missing") return bad("Reload this page before saving a financial change.", 409);
      if (decision === "conflict") return bad("This save identifier belongs to another request.", 409);
      if (decision === "replay") return NextResponse.json(await getSnapshot(userId), { headers });
    }
    if (input.action === "filing-year") {
      if (!Number.isInteger(input.year) || input.year < 2000 || input.year > 2100 ||
        typeof input.filed !== "boolean") return bad("Invalid tax filing year.");
      if (input.filed) {
        await prisma.salaryFiledYear.upsert({
          where: { userId_year: { userId, year: input.year } },
          create: { userId, year: input.year }, update: {},
        });
      } else {
        await prisma.salaryFiledYear.deleteMany({ where: { userId, year: input.year } });
      }
    } else if (input.action === "budget-create") {
      const b = input.source;
      if (!b || typeof b.name !== "string" || !b.name.trim() || b.name.length > 120 ||
        !validMoney(b.amount) || !["percent", "fixed"].includes(b.mode ?? "percent") ||
        ![b.savings, b.bills, b.allowance].every((n) =>
          typeof n === "number" && Number.isFinite(n) && n >= 0) ||
        (b.mode === "fixed"
          ? Math.abs(b.savings + b.bills + b.allowance - b.amount) >= 0.01 ||
            ![b.savings, b.bills, b.allowance].every(validDeduction)
          : Math.abs(b.savings + b.bills + b.allowance - 100) >= 0.001 ||
            [b.savings, b.bills, b.allowance].some((n) => n > 100))) {
        return bad("Budget income and its split must match exactly.");
      }
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const count = await tx.incomeSource.count({ where: { userId } });
        await tx.incomeSource.create({ data: {
          userId, name: b.name.trim(), order: count,
          splits: { create: [{ label: "Monthly income", amount: b.amount }] },
          categories: { create: ([
            ["Savings", b.savings, "#2aa89a"],
            ["Bills", b.bills, "#f97316"],
            ["Allowance", b.allowance, "#a78bfa"],
          ] as const).map(([name, value, hex]) => ({
            name, value, hex, mode: b.mode ?? "percent",
          })) },
        } });
      });
    } else if (input.action === "budget-delete") {
      if (!Number.isSafeInteger(input.sourceId) || input.sourceId <= 0) return bad("Invalid budget source.");
      const result = await prisma.incomeSource.deleteMany({
        where: { id: input.sourceId, userId },
      });
      if (!result.count) return bad("Budget source not found.", 404);
    } else if (input.action === "budget-source-rename") {
      if (!Number.isSafeInteger(input.sourceId) || input.sourceId < 1 ||
          typeof input.name !== "string" || !input.name.trim() || input.name.length > 120)
        return bad("Enter a valid income source name.");
      const result = await prisma.incomeSource.updateMany({
        where: { id: input.sourceId, userId }, data: { name: input.name.trim() },
      });
      if (!result.count) return bad("Budget source not found.", 404);
    } else if (input.action === "budget-split-create" || input.action === "budget-split-update") {
      if (typeof input.label !== "string" || !input.label.trim() ||
          input.label.length > 120 || !validDeduction(input.amount))
        return bad("Enter a split name and nonnegative amount.");
      if (input.action === "budget-split-create") {
        if (!Number.isSafeInteger(input.sourceId) || input.sourceId < 1 ||
            !await prisma.incomeSource.findFirst({ where: { id: input.sourceId, userId } }))
          return bad("Budget source not found.", 404);
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.incomeSplit.create({ data: {
            sourceId: input.sourceId, label: input.label.trim(), amount: input.amount,
          } });
        });
      } else {
        if (!Number.isSafeInteger(input.splitId) || input.splitId < 1)
          return bad("Select a valid income split.");
        const result = await prisma.incomeSplit.updateMany({
          where: { id: input.splitId, source: { userId } },
          data: { label: input.label.trim(), amount: input.amount },
        });
        if (!result.count) return bad("Income split not found.", 404);
      }
    } else if (input.action === "budget-split-delete") {
      if (!Number.isSafeInteger(input.splitId) || input.splitId < 1)
        return bad("Select a valid income split.");
      const result = await prisma.incomeSplit.deleteMany({
        where: { id: input.splitId, source: { userId } },
      });
      if (!result.count) return bad("Income split not found.", 404);
    } else if (input.action === "budget-category-create" || input.action === "budget-category-update") {
      if (typeof input.name !== "string" || !input.name.trim() || input.name.length > 120 ||
          !["fixed", "percent"].includes(input.mode) ||
          typeof input.value !== "number" || !Number.isFinite(input.value) ||
          input.value < 0 || input.value > 1_000_000_000 ||
          !Number.isSafeInteger(input.cutoffSplitCount) ||
          input.cutoffSplitCount < 0 || input.cutoffSplitCount > 100)
        return bad("Enter a valid budget category name, mode and value.");
      const fields = { name: input.name.trim(), mode: input.mode,
        value: input.value, cutoffSplitCount: input.cutoffSplitCount };
      if (input.action === "budget-category-create") {
        if (!Number.isSafeInteger(input.sourceId) || input.sourceId < 1 ||
            !await prisma.incomeSource.findFirst({ where: { id: input.sourceId, userId } }))
          return bad("Budget source not found.", 404);
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.budgetCategory.create({ data: {
            sourceId: input.sourceId, ...fields, hex: "#64748b",
          } });
        });
      } else {
        if (!Number.isSafeInteger(input.categoryId) || input.categoryId < 1)
          return bad("Select a valid category.");
        const result = await prisma.budgetCategory.updateMany({
          where: { id: input.categoryId, source: { userId } },
          data: fields,
        });
        if (!result.count) return bad("Budget category not found.", 404);
      }
    } else if (input.action === "budget-category-delete") {
      if (!Number.isSafeInteger(input.categoryId) || input.categoryId < 1)
        return bad("Select a valid category.");
      const result = await prisma.budgetCategory.deleteMany({
        where: { id: input.categoryId, source: { userId } },
      });
      if (!result.count) return bad("Budget category not found.", 404);
    } else if (input.action === "recurring-update") {
      const value = input.value;
      if (!validRecurring(value)) return bad("Check recurring salary types, contributions, tax settings and payment method.");
      const fields = {
        freelanceSalaryType: value.freelanceSalaryType, billsSalaryType: value.billsSalaryType,
        savingsSalaryType: value.savingsSalaryType,
        freelanceSss: value.freelanceSss, freelancePhilhealth: value.freelancePhilhealth,
        freelancePagibig: value.freelancePagibig, freelanceTaxType: value.freelanceTaxType,
        freelanceTaxAmount: value.freelanceTaxAmount,
        freelanceTaxDeclaredSalary: value.freelanceTaxDeclaredSalary,
        freelancePaymentMethod: value.freelancePaymentMethod,
      };
      await prisma.salaryRecurringConfig.upsert({
        where: { userId }, create: { userId, ...fields }, update: fields,
      });
    } else if (input.action === "default-create" || input.action === "default-update") {
      const d = input.value;
      if (!validDefault(d)) return bad("Enter valid recurring name, amount, category, salary rule and payment details.");
      const { section, subtype, salaryTypeOverride, paymentMethod } = defaultData(d);
      const data = { name: d.name.trim(), amount: d.amount, category: subtype,
        paymentMethod, salaryTypeOverride, splitForSemiMonthly: d.splitForSemiMonthly === true };
      if (input.action === "default-update") {
        if (!Number.isSafeInteger(input.id) || input.id < 1 ||
          (section === "bills" && input.id % 2 !== 0) ||
          (section === "goals" && input.id % 2 !== 1)) return bad("Invalid recurring default.");
        const id = Math.floor(input.id / 2);
        const result = section === "goals"
          ? await prisma.savingsGoal.updateMany({ where: { id, userId }, data })
          : await prisma.subscriptionDefault.updateMany({ where: { id, userId },
              data: { ...data, ...(d.subscribedAt ? { subscribedAt: new Date(d.subscribedAt + "T00:00:00Z") } : {}) } });
        if (!result.count) return bad("Recurring default not found.", 404);
      } else if (section === "goals") {
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.savingsGoal.create({ data: { userId, ...data } });
        });
      } else {
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.subscriptionDefault.create({ data: {
            userId, ...data,
            subscribedAt: new Date((d.subscribedAt || dtoDate(new Date())) + "T00:00:00Z"),
          } });
        });
      }
    } else if (input.action === "default-delete") {
      if (!Number.isSafeInteger(input.id) || input.id < 1) return bad("Invalid recurring default.");
      const id = Math.floor(input.id / 2);
      const result = input.id % 2 === 0
        ? await prisma.subscriptionDefault.deleteMany({ where: { id, userId } })
        : await prisma.savingsGoal.deleteMany({ where: { id, userId } });
      if (!result.count) return bad("Recurring default not found.", 404);
    } else if (input.action === "record") {
      const r = input.record;
      if (!r || !validMoney(r.amount) || !monthPattern.test(r.month ?? "") ||
        !dateValid(r.dateReceived) || !["employed", "freelance"].includes(r.type) ||
        !["monthly", "bi-monthly"].includes(r.frequency) ||
        !["first", "second"].includes(r.period) ||
        typeof r.notes !== "string" || r.notes.length > 500 ||
        ![r.sss, r.philhealth, r.pagibig, r.tax].every(validDeduction)) {
        return bad("Check salary amount, dates, type, notes and payslip deductions.");
      }
      const data = {
        amount: r.amount, month: new Date(r.month + "-01T00:00:00Z"),
        salaryType: r.type, frequency: r.frequency,
        period: r.frequency === "bi-monthly" ? r.period : null,
        dateReceived: new Date(r.dateReceived + "T00:00:00Z"),
        notes: r.notes.trim() || null,
        sssCentavos: r.type === "employed" ? toCentavos(r.sss) : null,
        philhealthCentavos: r.type === "employed" ? toCentavos(r.philhealth) : null,
        pagibigCentavos: r.type === "employed" ? toCentavos(r.pagibig) : null,
        taxCentavos: r.type === "employed" ? toCentavos(r.tax) : null,
      };
      if (r.id === 0) {
        let available = r.amount;
        const [rules, config] = await Promise.all([getDefaults(userId), getRecurring(userId)]);
        const proposed: { category: string; amount: number; destination?: string;
          paymentMethod: string; date: Date; notes: string }[] = [];
        if (applicable(validGate(config.freelanceSalaryType) ? config.freelanceSalaryType : "both", r.type)) {
          const contributions: [string, number][] = [
            ["SSS", config.freelanceSss], ["PhilHealth", config.freelancePhilhealth],
            ["Pag-IBIG", config.freelancePagibig],
            ["TAX", config.freelanceTaxType === "8_percent" ?
              Math.round(config.freelanceTaxDeclaredSalary * 8) / 100 : config.freelanceTaxAmount],
          ];
          for (const [category, amount] of contributions) {
            if (validMoney(amount)) proposed.push({ category: "Others", amount,
              destination: category, paymentMethod: config.freelancePaymentMethod,
              date: data.dateReceived, notes: "Freelance Defaults" });
          }
        }
        for (const rule of rules) {
          if (rule.salaryType !== "all" && rule.salaryType !== r.type) continue;
          proposed.push({ category: rule.category,
            amount: recurringDefaultAllocationAmount(rule.amount, rule.splitForSemiMonthly, {
              salaryType: r.type, frequency: r.frequency, period: r.period,
            }),
            destination: rule.name, paymentMethod: rule.paymentMethod,
            date: data.dateReceived,
            notes: rule.section === "goals" ? "Savings Goal" : "Bills & Subscriptions" });
        }
        const allocations = proposed.flatMap((item) => {
          if (!validMoney(item.amount) || item.amount > available + 0.001) return [];
          available = Math.round((available - item.amount) * 100) / 100;
          return [item];
        });
        await prisma.$transaction(async (tx) => {
          await claimReceipt(tx, input, userId);
          await tx.salaryRecord.create({ data: {
            userId, ...data, allocations: { create: allocations },
          } });
        });
      } else {
        if (!Number.isSafeInteger(r.id) || r.id < 1) return bad("Invalid salary record.");
        const row = await prisma.salaryRecord.findFirst({
          where: { id: r.id, userId, status: "active" },
          include: { allocations: { select: { amount: true } } },
        });
        if (!row) return bad("Active salary record not found.", 404);
        if (row.allocations.reduce((sum, a) => sum + a.amount, 0) > r.amount + 0.001) {
          return bad("Existing allocations exceed the new salary amount. Increase salary before saving.");
        }
        await prisma.salaryRecord.updateMany({ where: { id: r.id, userId, status: "active" }, data });
      }
    } else if (input.action === "allocation") {
      const a = input.allocation;
      if (!Number.isSafeInteger(input.recordId) || input.recordId < 1 ||
        !a || !["Savings", "Loan", "Internet", "Electricity", "Allowance", "Others"].includes(a.category) ||
        !validMoney(a.amount) || !dateValid(a.date) ||
        typeof a.notes !== "string" || !a.notes.trim() || a.notes.length > 500 ||
        typeof a.destination !== "string" || a.destination.length > 120 ||
        !["Physical", "Online"].includes(a.paymentMethod) ||
        typeof a.provider !== "string" || a.provider.length > 100 ||
        (a.paymentMethod === "Online" && !a.provider.trim()) ||
        (a.loanId !== undefined && (!Number.isSafeInteger(a.loanId) || a.loanId < 1 || a.category !== "Loan"))) {
        return bad("Enter an allocation amount, date, notes and valid payment details.");
      }
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const row = await tx.salaryRecord.findFirst({
          where: { id: input.recordId, userId, status: "active" },
          include: { allocations: { select: { amount: true } } },
        });
        if (!row) throw new Error("Active salary record not found.");
        const remaining = row.amount - row.allocations.reduce((sum, v) => sum + v.amount, 0);
        if (a.amount > remaining + 0.001) throw new Error("Allocation exceeds the unallocated salary balance.");
        let loanId: number | null = null;
        let loanTransactionId: number | null = null;
        if (a.loanId) {
          const loan = await tx.loan.findFirst({
            where: { id: a.loanId, userId, status: "active", loanType: "to_self" },
          });
          if (!loan) throw new Error("Select an active own-loan for repayment.");
          if (a.amount > loan.remainingBalance + 0.001) throw new Error("Loan repayment exceeds the balance.");
          const updated = await tx.loan.updateMany({
            where: { id: loan.id, userId, status: "active", remainingBalance: { gte: a.amount } },
            data: { remainingBalance: { decrement: a.amount } },
          });
          if (!updated.count) throw new Error("Loan repayment exceeds the balance.");
          const transaction = await tx.transaction.create({
            data: {
              loanId: loan.id, type: "principal_payment", amount: a.amount,
              transactionDate: new Date(a.date + "T00:00:00Z"), notes: "Salary allocation payment",
            },
          });
          loanId = loan.id;
          loanTransactionId = transaction.id;
          if (loan.fromBalance) {
            const nextBalance = loan.remainingBalance - a.amount;
            const existing = await tx.expense.findFirst({
              where: { userId, loanId: loan.id, source: "loan" },
            });
            const data = { amount: nextBalance, principalAmount: loan.principal,
              status: nextBalance > 0 ? "active" : "archived" };
            if (existing) await tx.expense.update({ where: { id: existing.id }, data });
            else await tx.expense.create({
              data: { userId, loanId: loan.id, source: "loan", name: loan.name, ...data },
            });
          }
        }
        await tx.salaryAllocation.create({
          data: {
            salaryRecordId: row.id, category: a.category,
            amount: a.amount, date: new Date(a.date + "T00:00:00Z"),
            paymentMethod: a.paymentMethod,
            onlineProvider: a.paymentMethod === "Online" ? a.provider.trim() : null,
            destination: a.destination.trim() || null, notes: a.notes.trim(),
            loanId, loanTransactionId,
          },
        });
      });
    } else if (input.action === "allocation-delete") {
      if (!Number.isSafeInteger(input.allocationId) || input.allocationId < 1) return bad("Invalid allocation ID.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const allocation = await tx.salaryAllocation.findFirst({
          where: { id: input.allocationId, salaryRecord: { userId } },
        });
        if (!allocation) throw new Error("Allocation not found.");
        if (allocation.loanId && allocation.loanTransactionId) {
          const loan = await tx.loan.findFirst({
            where: { id: allocation.loanId, userId },
          });
          if (!loan) throw new Error("Linked loan not found.");
          await tx.loan.update({ where: { id: loan.id },
            data: { remainingBalance: { increment: allocation.amount } },
          });
          await tx.transaction.delete({
            where: { id: allocation.loanTransactionId, loanId: loan.id },
          });
          if (loan.fromBalance) {
            await tx.expense.updateMany({
              where: { userId, loanId: loan.id, source: "loan" },
              data: { amount: loan.remainingBalance + allocation.amount,
                status: loan.status === "active" ? "active" : loan.status === "trashed" ? "trashed" : "archived" },
            });
          }
        }
        await tx.salaryAllocation.delete({ where: { id: allocation.id } });
      });
    } else if (input.action === "record-delete") {
      if (!Number.isSafeInteger(input.recordId) || input.recordId < 1) return bad("Invalid Salary ID.");
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        const row = await tx.salaryRecord.findFirst({
          where: { id: input.recordId, userId, status: "trashed" },
          include: { allocations: true },
        });
        if (!row) throw new Error("Only a Salary record in your Bin may be permanently deleted.");
        for (const allocation of row.allocations) {
          if (!allocation.loanId || !allocation.loanTransactionId) continue;
          const loan = await tx.loan.findFirst({ where: { id: allocation.loanId, userId } });
          if (!loan) throw new Error("Linked loan not found.");
          await tx.loan.update({ where: { id: loan.id },
            data: { remainingBalance: { increment: allocation.amount } },
          });
          await tx.transaction.delete({ where: { id: allocation.loanTransactionId, loanId: loan.id } });
          if (loan.fromBalance) {
            await tx.expense.updateMany({ where: { userId, loanId: loan.id, source: "loan" },
              data: { amount: loan.remainingBalance + allocation.amount,
                status: loan.status === "active" ? "active" : loan.status === "trashed" ? "trashed" : "archived" },
            });
          }
        }
        await tx.salaryRecord.delete({ where: { id: row.id } });
      });
    } else if (input.action === "record-status") {
      if (!Number.isSafeInteger(input.recordId) || input.recordId < 1 ||
        !["active", "archived", "trashed"].includes(input.status)) return bad("Invalid status.");
      const row = await prisma.salaryRecord.updateMany({
        where: { id: input.recordId, userId }, data: { status: input.status },
      });
      if (!row.count) return bad("Salary record not found.", 404);
    } else {
      return bad("Unsupported Salary action.");
    }
    return NextResponse.json(await getSnapshot(userId), { headers });
  } catch (error) {
    if (needsReceipt && couldBeReceiptRace(error) &&
        await receiptDecision(input, userId) === "replay") {
      return NextResponse.json(await getSnapshot(userId), { headers });
    }
    if (error instanceof Error &&
      /^(Active salary record not found|Allocation exceeds|Select an active|Loan repayment exceeds|Allocation not found|Linked loan not found|Only a Salary)/.test(error.message)) {
      return bad(error.message);
    }
    return bad("Salary save failed. Reload before retrying.", 503);
  }
}
