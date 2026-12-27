import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionPayload } from "@/lib/session";
import { isV2Deployment } from "@/lib/v2-staging-config";
import { claimReceipt, couldBeReceiptRace, receiptDecision } from "@/lib/v2-mutation-receipts";
import {
  calculatePeriod, correctElectricityReceipt, validateProperty, type ElectricityProperty,
  type BillingMode, type PaymentStatus, type ReceiptPaymentMethod,
} from "@/app/v2-demo/electricity-demo-data";

export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "private, no-store" };

type StagingAction =
  | { action: "create-property"; property: ElectricityProperty }
  | { action: "edit-property"; property: ElectricityProperty }
  | { action: "create-period"; propertyId: string; month: string; totalBillPhp: number; totalKwh: number; readings: Record<string, number>; notes: string;
      paymentMethod: ReceiptPaymentMethod; onlineProvider: string }
  | { action: "edit-period"; propertyId: string; periodId: string; totalBillPhp: number; totalKwh: number;
      paymentMethod: ReceiptPaymentMethod; onlineProvider: string; readings?: Record<string, number> }
  | { action: "correct-starting-reading"; propertyId: string; tenantId: string; startingReading: number }
  | { action: "property-status"; propertyId: string; status: string }
  | { action: "period-status"; propertyId: string; periodId: string; status: string }
  | { action: "payment-status"; propertyId: string; periodId: string; tenantId: string; status: string }
  | { action: "property-delete"; propertyId: string }
  | { action: "period-delete"; propertyId: string; periodId: string };

function isStaging() {
  return isV2Deployment();
}
const bad = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status, headers: noStore });
function dbId(value: string): number | null {
  if (typeof value !== "string" || !/^[1-9]\d{0,12}$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}
function normalizeStatus(value: string) {
  return value === "archive" ? "archived" : value === "bin" ? "trashed" : value;
}
function uiStatus(value: string) {
  return value === "archived" ? "archive" : value === "trashed" ? "bin" : value;
}
function dateMonth(date: Date) {
  return date.toISOString().slice(0, 7);
}
const included = {
  tenants: { orderBy: { displayOrder: "asc" as const } },
  periods: {
    orderBy: { month: "asc" as const },
    include: {
      readings: true,
      billLines: true,
    },
  },
};

async function getProperties(userId: number) {
  const rows = await prisma.property.findMany({
    where: { userId },
    orderBy: { id: "asc" },
    include: included,
  });
  return rows.map((p): ElectricityProperty => ({
    id: String(p.id),
    name: p.name,
    strategy: p.strategy as BillingMode,
    status: uiStatus(p.status) as ElectricityProperty["status"],
    tenants: p.tenants.map((t) => ({
      id: String(t.id), name: t.name, isMainMeterHolder: t.isMainMeterHolder,
      startingReading: t.startingReading,
    })),
    periods: p.periods.map((period) => ({
      id: String(period.id),
      month: dateMonth(period.month),
      totalBillCentavos: period.totalBillCentavos,
      totalKwh: period.totalKwh,
      notes: period.notes ?? "",
      paymentMethod: (period.paymentMethod ?? "") as ReceiptPaymentMethod,
      onlineProvider: period.onlineProvider ?? "",
      status: uiStatus(period.status) as "active" | "archive" | "bin",
      readings: Object.fromEntries(period.readings.map((r) => [String(r.tenantId), r.cumulativeKwh])),
      lines: period.billLines.map((line) => ({
        tenantId: String(line.tenantId),
        usageKwh: line.kwhUsed,
        lossShareKwh: line.lossShareKwh,
        amountCentavos: line.finalBillCentavos,
        paymentStatus: line.paymentStatus as PaymentStatus,
      })),
    })),
  }));
}
function checkProperty(property: ElectricityProperty) {
  validateProperty(property);
  if (property.name.length > 120 || property.tenants.length > 30 ||
    property.tenants.some((t) => t.name.length > 120) ||
    new Set(property.tenants.map((t) => t.name.toLowerCase().trim())).size !== property.tenants.length ||
    property.periods.length > 0) {
    throw new Error("Enter a property with distinct tenant names and no unsaved billing periods.");
  }
}

export async function GET() {
  if (!isStaging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again to load records.", 401);
  try {
    return NextResponse.json({ properties: await getProperties(session.userId) }, { headers: noStore });
  } catch {
    return bad("Unable to load Electricity records. Please retry.", 503);
  }
}

export async function POST(request: NextRequest) {
  if (!isStaging()) return bad("Not found.", 404);
  const session = await getSessionPayload();
  if (!session) return bad("Session expired. Sign in again before saving.", 401);
  let input: StagingAction & { mutationId?: string };
  try {
    input = await request.json() as StagingAction;
    if (!input || typeof input.action !== "string") return bad("Invalid request.");
  } catch {
    return bad("Invalid request.");
  }
  const userId = session.userId;
  const needsReceipt = input.action === "create-property" || input.action === "create-period";
  try {
    if (needsReceipt) {
      const decision = await receiptDecision(input, userId);
      if (decision === "missing") return bad("Reload this page before creating a billing record.", 409);
      if (decision === "conflict") return bad("This save identifier belongs to another request.", 409);
      if (decision === "replay") {
        return NextResponse.json({ properties: await getProperties(userId) }, { headers: noStore });
      }
    }
    if (input.action === "create-property") {
      const property = input.property;
      if (!property || !Array.isArray(property.tenants)) return bad("Invalid property.");
      checkProperty(property);
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        await tx.property.create({
          data: {
            userId, name: property.name.trim(), strategy: property.strategy,
            tenants: { create: property.tenants.map((t, index) => ({
              name: t.name.trim(), isMainMeterHolder: t.isMainMeterHolder,
              startingReading: t.isMainMeterHolder ? null : t.startingReading,
              displayOrder: index,
            })) },
          },
        });
      });
    } else if (input.action === "edit-property") {
      const property = input.property;
      const id = property && dbId(property.id);
      if (!property || !id) return bad("Invalid property ID.");
      // A copied property must never lose tenant membership or billing history.
      const current = await prisma.property.findFirst({
        where: { id, userId },
        include: { tenants: { orderBy: { displayOrder: "asc" } }, _count: { select: { periods: true } } },
      });
      if (!current || current.status !== "active") return bad("Active property not found.", 404);
      checkProperty({ ...property, periods: [] });
      if (current._count.periods > 0) {
        if (current.tenants.length !== property.tenants.length ||
          current.tenants.some((t, i) => String(t.id) !== property.tenants[i].id)) {
          return bad("Tenant membership cannot change after billing history exists.");
        }
        if (current.strategy !== property.strategy ||
          current.tenants.some((t, i) =>
            t.isMainMeterHolder !== property.tenants[i].isMainMeterHolder ||
            t.startingReading !== property.tenants[i].startingReading)) {
          return bad("Billing strategy and meter baselines are locked after billing history exists.");
        }
        await prisma.$transaction([
          prisma.property.update({ where: { id }, data: { name: property.name.trim() } }),
          ...current.tenants.map((t, i) => prisma.tenant.update({
            where: { id: t.id }, data: { name: property.tenants[i].name.trim() },
          })),
        ]);
      } else {
        // With no bills or readings, changing tenant membership cannot orphan any history.
        await prisma.$transaction(async (tx) => {
          await tx.property.update({
            where: { id }, data: { name: property.name.trim(), strategy: property.strategy },
          });
          await tx.tenant.deleteMany({ where: { propertyId: id } });
          await tx.tenant.createMany({
            data: property.tenants.map((t, index) => ({
              propertyId: id, name: t.name.trim(), displayOrder: index,
              isMainMeterHolder: t.isMainMeterHolder,
              startingReading: t.isMainMeterHolder ? null : t.startingReading,
            })),
          });
        });
      }
    } else if (input.action === "create-period") {
      const propertyId = dbId(input.propertyId);
      if (!propertyId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(input.month)) return bad("Select a valid property and month.");
      const owned = await prisma.property.findFirst({
        where: { id: propertyId, userId, status: "active" }, select: { id: true },
      });
      if (!owned) return bad("Active property not found.", 404);
      const [property] = (await getProperties(userId)).filter((p) => p.id === String(propertyId));
      if (!property) return bad("Property not found.", 404);
      if (property.periods.some((p) => p.month === input.month)) {
        return bad("This month already exists, including archived or binned records. Restore the existing month.");
      }
      const period = calculatePeriod(property, {
        id: crypto.randomUUID(), month: input.month,
        totalBillPhp: input.totalBillPhp, totalKwh: input.totalKwh,
        readings: input.readings, notes: input.notes,
        paymentMethod: input.paymentMethod, onlineProvider: input.onlineProvider,
      });
      await prisma.$transaction(async (tx) => {
        await claimReceipt(tx, input, userId);
        await tx.billingPeriod.create({
          data: {
            propertyId, month: new Date(input.month + "-01T00:00:00.000Z"),
            totalBillCentavos: period.totalBillCentavos, totalKwh: period.totalKwh,
            notes: period.notes,
            paymentMethod: period.paymentMethod || null,
            onlineProvider: period.paymentMethod === "Online" ? period.onlineProvider : null,
            readings: { create: Object.entries(period.readings).map(([tenantId, cumulativeKwh]) => ({
              tenantId: dbId(tenantId)!, cumulativeKwh,
            })) },
            billLines: { create: period.lines.map((l) => ({
              tenantId: dbId(l.tenantId)!, kwhUsed: l.usageKwh, lossShareKwh: l.lossShareKwh,
              finalBillCentavos: l.amountCentavos, paymentStatus: "UNPAID",
            })) },
          },
        });
      });
    } else if (input.action === "edit-period") {
      const propertyId = dbId(input.propertyId), periodId = dbId(input.periodId);
      if (!propertyId || !periodId) return bad("Select a valid period.");
      const existing = await prisma.billingPeriod.findFirst({
        where: { id: periodId, propertyId, status: "active", property: { userId, status: "active" } },
        select: { id: true },
      });
      if (!existing) return bad("Active billing period not found.", 404);
      const property = (await getProperties(userId)).find((item) => item.id === input.propertyId);
      if (!property) return bad("Property not found.", 404);
      const currentPeriod = property.periods.find((p) => p.id === input.periodId);
      if (!currentPeriod) return bad("Billing period not found.", 404);

      if (input.readings && Object.keys(input.readings).length > 0) {
        const priorProperty: ElectricityProperty = {
          ...property,
          periods: property.periods.filter((p) => p.id !== input.periodId && p.month < currentPeriod.month),
        };
        const recalculated = calculatePeriod(priorProperty, {
          id: currentPeriod.id,
          month: currentPeriod.month,
          totalBillPhp: input.totalBillPhp,
          totalKwh: input.totalKwh,
          readings: input.readings,
          notes: currentPeriod.notes,
          paymentMethod: input.paymentMethod ?? currentPeriod.paymentMethod,
          onlineProvider: input.onlineProvider ?? currentPeriod.onlineProvider,
        });
        await prisma.$transaction([
          prisma.billingPeriod.update({ where: { id: periodId }, data: {
            totalBillCentavos: recalculated.totalBillCentavos, totalKwh: recalculated.totalKwh,
            paymentMethod: recalculated.paymentMethod || null,
            onlineProvider: recalculated.paymentMethod === "Online" ? recalculated.onlineProvider : null,
          } }),
          ...Object.entries(recalculated.readings).map(([tenantId, cumulativeKwh]) =>
            prisma.meterReading.upsert({
              where: { billingPeriodId_tenantId: { billingPeriodId: periodId, tenantId: dbId(tenantId)! } },
              update: { cumulativeKwh },
              create: { billingPeriodId: periodId, tenantId: dbId(tenantId)!, cumulativeKwh },
            })
          ),
          ...recalculated.lines.map((line) => prisma.tenantBillLine.update({
            where: { billingPeriodId_tenantId: {
              billingPeriodId: periodId, tenantId: dbId(line.tenantId)!,
            } },
            data: { kwhUsed: line.usageKwh, finalBillCentavos: line.amountCentavos, lossShareKwh: line.lossShareKwh },
          })),
        ]);
      } else {
        const corrected = correctElectricityReceipt(property, input.periodId, input);
        await prisma.$transaction([
          prisma.billingPeriod.update({ where: { id: periodId }, data: {
            totalBillCentavos: corrected.totalBillCentavos, totalKwh: corrected.totalKwh,
            paymentMethod: corrected.paymentMethod || null,
            onlineProvider: corrected.paymentMethod === "Online" ? corrected.onlineProvider : null,
          } }),
          ...corrected.lines.map((line) => prisma.tenantBillLine.update({
            where: { billingPeriodId_tenantId: {
              billingPeriodId: periodId, tenantId: dbId(line.tenantId)!,
            } },
            data: { finalBillCentavos: line.amountCentavos, lossShareKwh: line.lossShareKwh },
          })),
        ]);
      }
    } else if (input.action === "correct-starting-reading") {
      const propertyId = dbId(input.propertyId), tenantId = dbId(input.tenantId);
      if (!propertyId || !tenantId ||
          typeof input.startingReading !== "number" ||
          !Number.isFinite(input.startingReading) || input.startingReading < 0) {
        return bad("Select a tenant and a valid nonnegative starting reading.");
      }
      const tenant = await prisma.tenant.findFirst({
        where: { id: tenantId, propertyId, property: { userId, status: "active" },
          isMainMeterHolder: false },
        include: {
          readings: { orderBy: { billingPeriod: { month: "asc" } }, take: 1 },
        },
      });
      if (!tenant) return bad("Active tenant not found.", 404);
      if (tenant.readings[0] &&
          input.startingReading > tenant.readings[0].cumulativeKwh) {
        return bad("The corrected baseline cannot exceed the first recorded cumulative reading.");
      }
      // Historical bill lines and meter readings stay untouched by design.
      await prisma.tenant.update({ where: { id: tenantId },
        data: { startingReading: input.startingReading } });
    } else if (input.action === "property-delete") {
      const id = dbId(input.propertyId);
      if (!id) return bad("Invalid property ID.");
      const result = await prisma.property.deleteMany({
        where: { id, userId, status: "trashed" },
      });
      if (!result.count) return bad("Only a property in your Bin can be permanently deleted.", 404);
    } else if (input.action === "period-delete") {
      const propertyId = dbId(input.propertyId), periodId = dbId(input.periodId);
      if (!propertyId || !periodId) return bad("Invalid billing period.");
      const result = await prisma.billingPeriod.deleteMany({
        where: { id: periodId, propertyId, status: "trashed", property: { userId } },
      });
      if (!result.count) return bad("Only a period in your Bin can be permanently deleted.", 404);
    } else if (input.action === "property-status") {
      const id = dbId(input.propertyId), status = normalizeStatus(input.status);
      if (!id || !["active", "archived", "trashed"].includes(status)) return bad("Invalid property or status.");
      const result = await prisma.property.updateMany({
        where: { id, userId }, data: { status },
      });
      if (!result.count) return bad("Property not found.", 404);
      // Preserve each existing billing period's own status; never discard its history.
    } else if (input.action === "period-status") {
      const propertyId = dbId(input.propertyId), periodId = dbId(input.periodId);
      const status = normalizeStatus(input.status);
      if (!propertyId || !periodId || !["active", "archived", "trashed"].includes(status)) return bad("Invalid billing status.");
      const result = await prisma.billingPeriod.updateMany({
        where: { id: periodId, propertyId, property: { userId } }, data: { status },
      });
      if (!result.count) return bad("Billing period not found.", 404);
    } else if (input.action === "payment-status") {
      const propertyId = dbId(input.propertyId), periodId = dbId(input.periodId), tenantId = dbId(input.tenantId);
      if (!propertyId || !periodId || !tenantId ||
        !["UNPAID", "PARTIAL", "PAID"].includes(input.status)) return bad("Invalid payment status.");
      const result = await prisma.tenantBillLine.updateMany({
        where: {
          tenantId, billingPeriodId: periodId,
          billingPeriod: { propertyId, status: "active", property: { userId, status: "active" } },
        },
        data: { paymentStatus: input.status },
      });
      if (!result.count) return bad("Active bill line not found.", 404);
    } else {
      return bad("Unsupported Electricity action.");
    }
    return NextResponse.json({ properties: await getProperties(userId) }, { headers: noStore });
  } catch (e) {
    if (needsReceipt && couldBeReceiptRace(e) &&
        await receiptDecision(input, userId) === "replay") {
      return NextResponse.json({ properties: await getProperties(userId) }, { headers: noStore });
    }
    if (e instanceof Error && /^(Enter |Add |Choose |Current |Metered |A billing |Starting |At least |This billing |Billing method|Select |Receipt |Shared-loss |Active billing |Active tenant |The corrected baseline)/.test(e.message)) {
      return bad(e.message);
    }
    return bad("The save failed. No confirmation was recorded; reload before retrying.", 503);
  }
}
