import {
  calculateBill, toCentavos, type BillingStrategyInput,
} from "../../lib/electricity-calc";

export const ELECTRICITY_DEMO_KEY = "buta-v2-electricity-demo-v1";
export type BillingMode = "MAIN_TENANT_RESIDUAL" | "SHARED_LOSS_SPLIT";
export type PeriodStatus = "active" | "archive" | "bin";
export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID";
export type ReceiptPaymentMethod = "" | "Physical" | "Online";
export type ElectricityTenant = {
  id: string;
  name: string;
  isMainMeterHolder: boolean;
  startingReading: number | null;
};
export type ElectricityBillLine = {
  tenantId: string;
  usageKwh: number;
  lossShareKwh: number;
  amountCentavos: number;
  paymentStatus: PaymentStatus;
};
export type ElectricityPeriod = {
  id: string;
  month: string;
  totalBillCentavos: number;
  totalKwh: number;
  readings: Record<string, number>;
  lines: ElectricityBillLine[];
  status: PeriodStatus;
  notes: string;
  paymentMethod?: ReceiptPaymentMethod;
  onlineProvider?: string;
};
export type ElectricityProperty = {
  id: string;
  name: string;
  strategy: BillingMode;
  tenants: ElectricityTenant[];
  periods: ElectricityPeriod[];
  status?: PeriodStatus;
};

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;
const nonnegative = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0;
const validCents = (n: unknown): n is number =>
  nonnegative(n) && Number.isSafeInteger(n);
export const php = (centavos: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(centavos / 100);

/**
 * Reconstruct the original Electricity receipt reconciliation from saved lines.
 * Derived values avoid changing existing demo data in browser storage.
 */
export function reconcileElectricityPeriod(period: ElectricityPeriod) {
  const measuredKwh = period.lines.reduce((sum, line) => sum + line.usageKwh, 0);
  const lossKwh = period.lines.reduce((sum, line) => sum + line.lossShareKwh, 0);
  const rateCentavos = period.totalKwh > 0 ? period.totalBillCentavos / period.totalKwh : 0;
  // Round the aggregate once to match the original Electricity detail page.
  const baseBillCentavos = Math.round(measuredKwh * rateCentavos);
  const finalBillCentavos = period.lines.reduce((sum, line) => sum + line.amountCentavos, 0);
  return {
    lines: period.lines.map((line) => ({
      tenantId: line.tenantId,
      baseBillCentavos: Math.round(line.usageKwh * rateCentavos),
      actualKwhShareKwh: line.usageKwh + line.lossShareKwh,
      usageSharePercent: measuredKwh > 0 ? (line.usageKwh / measuredKwh) * 100 : 0,
    })),
    measuredKwh,
    baseBillCentavos,
    lossKwh,
    lossPercent: measuredKwh > 0 ? (lossKwh / measuredKwh) * 100 : 0,
    lossCentavos: period.totalBillCentavos - baseBillCentavos,
    finalBillCentavos,
    differenceCentavos: finalBillCentavos - period.totalBillCentavos,
    matchesReceipt: finalBillCentavos === period.totalBillCentavos,
  };
}

export function validateProperty(property: ElectricityProperty): void {
  if (!property.id || !property.name.trim() || !["MAIN_TENANT_RESIDUAL", "SHARED_LOSS_SPLIT"].includes(property.strategy)) {
    throw new Error("Provide a property name and valid billing method.");
  }
  if (!Array.isArray(property.tenants) || property.tenants.length < 2 ||
    new Set(property.tenants.map((tenant) => tenant.id)).size !== property.tenants.length ||
    property.tenants.some((tenant) => !tenant.id || !tenant.name.trim() ||
      (!tenant.isMainMeterHolder && !nonnegative(tenant.startingReading)))) {
    throw new Error("Add at least two tenants with valid starting readings.");
  }
  const mainCount = property.tenants.filter((tenant) => tenant.isMainMeterHolder).length;
  if ((property.strategy === "MAIN_TENANT_RESIDUAL" && mainCount !== 1) ||
    (property.strategy === "SHARED_LOSS_SPLIT" && mainCount !== 0)) {
    throw new Error("Choose exactly one main meter holder for the selected billing method.");
  }
}

export function latestReading(property: ElectricityProperty, tenantId: string): number | null {
  const tenant = property.tenants.find((item) => item.id === tenantId);
  if (!tenant || tenant.isMainMeterHolder) return null;
  const latest = property.periods
    .filter((period) => period.status !== "bin" && nonnegative(period.readings[tenantId]))
    .sort((a, b) => b.month.localeCompare(a.month))[0];
  return latest?.readings[tenantId] ?? tenant.startingReading;
}

export function calculatePeriod(
  property: ElectricityProperty,
  input: { id: string; month: string; totalBillPhp: number; totalKwh: number; readings: Record<string, number>; notes?: string;
    paymentMethod?: ReceiptPaymentMethod; onlineProvider?: string }
): ElectricityPeriod {
  validateProperty(property);
  if (!monthPattern.test(input.month) || !input.id ||
    !Number.isFinite(input.totalBillPhp) || input.totalBillPhp <= 0 ||
    !Number.isFinite(input.totalKwh) || input.totalKwh <= 0 ||
    Math.abs(input.totalBillPhp * 100 - Math.round(input.totalBillPhp * 100)) > 1e-6) {
    throw new Error("Enter a month, positive bill in pesos, and positive receipt kWh.");
  }
  if (property.periods.some((period) => period.month === input.month && period.status !== "bin")) {
    throw new Error("A billing period already exists for that month.");
  }
  // Only append periods: inserting an older month would invalidate later reading deltas.
  if (property.periods.some((period) => period.month > input.month && period.status !== "bin")) {
    throw new Error("Add months in order to preserve the recorded meter-reading history.");
  }
  const numericIds = new Map(property.tenants.map((tenant, index) => [tenant.id, index + 1]));
  const usages = property.tenants.map((tenant) => {
    if (tenant.isMainMeterHolder) {
      return { tenantId: numericIds.get(tenant.id)!, isMainMeterHolder: true, kwhUsed: 0 };
    }
    const current = input.readings[tenant.id], previous = latestReading(property, tenant.id);
    if (!nonnegative(current) || previous === null || current < previous) {
      throw new Error("Current readings must be numbers at least as high as the previous readings.");
    }
    return { tenantId: numericIds.get(tenant.id)!, isMainMeterHolder: false, kwhUsed: current - previous };
  });
  const measured = usages.reduce((sum, tenant) => sum + tenant.kwhUsed, 0);
  if (measured > input.totalKwh + 1e-6) {
    throw new Error("Metered usage exceeds the receipt kWh. Check the readings before saving.");
  }
  if (property.strategy === "SHARED_LOSS_SPLIT" && measured === 0) {
    throw new Error("At least one tenant must have recorded usage to divide the bill.");
  }
  const calcInput: BillingStrategyInput = {
    totalBillPhp: input.totalBillPhp, totalKwh: input.totalKwh, tenants: usages,
  };
  const bill = calculateBill(property.strategy, calcInput);
  // Distribute rounding remainder to the largest bill, so tenant cents sum exactly to receipt cents.
  const amounts = bill.map((line) => toCentavos(line.finalBillPhp));
  const difference = toCentavos(input.totalBillPhp) - amounts.reduce((sum, value) => sum + value, 0);
  const largestIndex = amounts.indexOf(Math.max(...amounts));
  amounts[largestIndex] += difference;

  return {
    id: input.id, month: input.month, totalBillCentavos: toCentavos(input.totalBillPhp),
    totalKwh: input.totalKwh,
    readings: Object.fromEntries(property.tenants.filter((t) => !t.isMainMeterHolder).map((tenant) => [tenant.id, input.readings[tenant.id]])),
    lines: bill.map((line, index) => ({
      tenantId: property.tenants.find((tenant) => numericIds.get(tenant.id) === line.tenantId)!.id,
      usageKwh: line.kwhUsed, lossShareKwh: line.lossShareKwh,
      amountCentavos: amounts[index], paymentStatus: "UNPAID" as const,
    })),
    status: "active", notes: input.notes?.trim() ?? "",
    paymentMethod: input.paymentMethod ?? "", onlineProvider: input.paymentMethod === "Online" ? input.onlineProvider?.trim() ?? "" : "",
  };
}


/**
 * Recalculate bill shares from the existing metered kWh, not new readings.
 * This corrects a provider receipt while preserving meter continuity and
 * tenant paid/partial/unpaid statuses, and reconciles every centavo.
 */
export function correctElectricityReceipt(
  property: ElectricityProperty,
  periodId: string,
  input: { totalBillPhp: number; totalKwh: number; paymentMethod: ReceiptPaymentMethod; onlineProvider: string },
): ElectricityPeriod {
  const previous = property.periods.find((period) => period.id === periodId);
  if (!previous) throw new Error("Billing period not found.");
  if (!Number.isFinite(input.totalBillPhp) || input.totalBillPhp <= 0 ||
      Math.abs(input.totalBillPhp * 100 - Math.round(input.totalBillPhp * 100)) > 1e-6 ||
      !Number.isFinite(input.totalKwh) || input.totalKwh <= 0 ||
      !["", "Physical", "Online"].includes(input.paymentMethod) ||
      (input.paymentMethod === "Online" && (!input.onlineProvider.trim() || input.onlineProvider.length > 100))) {
    throw new Error("Enter a positive receipt, valid kWh and payment method.");
  }
  const measured = previous.lines.reduce((sum, line) => sum + line.usageKwh, 0);
  if (input.totalKwh + 1e-6 < measured) throw new Error("Receipt kWh cannot be less than saved metered usage.");
  if (property.strategy === "SHARED_LOSS_SPLIT" && measured <= 0) {
    throw new Error("Shared-loss billing requires a positive metered reading.");
  }
  const tenantIndexes = new Map(property.tenants.map((tenant, index) => [tenant.id, index + 1]));
  const computed = calculateBill(property.strategy, {
    totalBillPhp: input.totalBillPhp,
    totalKwh: input.totalKwh,
    tenants: previous.lines.map((line) => ({
      tenantId: tenantIndexes.get(line.tenantId)!,
      kwhUsed: line.usageKwh,
      isMainMeterHolder: property.tenants.find((tenant) => tenant.id === line.tenantId)!.isMainMeterHolder,
    })),
  });
  const values = computed.map((line) => toCentavos(line.finalBillPhp));
  const difference = toCentavos(input.totalBillPhp) - values.reduce((sum, value) => sum + value, 0);
  values[values.indexOf(Math.max(...values))] += difference;
  return {
    ...previous,
    totalBillCentavos: toCentavos(input.totalBillPhp),
    totalKwh: input.totalKwh,
    paymentMethod: input.paymentMethod,
    onlineProvider: input.paymentMethod === "Online" ? input.onlineProvider.trim() : "",
    lines: computed.map((line, index) => ({
      ...previous.lines.find((prior) => tenantIndexes.get(prior.tenantId) === line.tenantId)!,
      usageKwh: line.kwhUsed,
      lossShareKwh: line.lossShareKwh,
      amountCentavos: values[index],
    })),
  };
}

export function readElectricity(raw: string | null): ElectricityProperty[] {
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error("Invalid electricity demo records.");
  for (const item of data) {
    if (!item || typeof item !== "object" || !("tenants" in item) || !("periods" in item) ||
      !Array.isArray(item.tenants) || !Array.isArray(item.periods)) throw new Error("Invalid electricity property.");
    const property = item as ElectricityProperty;
    validateProperty(property);
    if (property.status !== undefined && !["active", "archive", "bin"].includes(property.status)) throw new Error("Invalid property status.");
    for (const period of property.periods) {
      if (!period || !monthPattern.test(period.month) || !validCents(period.totalBillCentavos) ||
        !nonnegative(period.totalKwh) || !["active", "archive", "bin"].includes(period.status) ||
        !Array.isArray(period.lines) || typeof period.notes !== "string" ||
        !period.lines.every((line) => property.tenants.some((t) => t.id === line.tenantId) &&
          validCents(line.amountCentavos) && ["UNPAID", "PARTIAL", "PAID"].includes(line.paymentStatus))) {
        throw new Error("Invalid saved electricity billing period.");
      }
    }
  }
  return data as ElectricityProperty[];
}

export function saveElectricity(
  storage: Pick<Storage, "getItem" | "setItem">, properties: ElectricityProperty[]
): void {
  const encoded = JSON.stringify(properties);
  storage.setItem(ELECTRICITY_DEMO_KEY, encoded);
  if (storage.getItem(ELECTRICITY_DEMO_KEY) !== encoded) {
    throw new Error("Electricity save verification failed.");
  }
}

/**
 * Fictional, deterministic fixtures for preview acceptance testing.
 * Both billing methods reuse production calculation rules so fixture totals reconcile.
 */
export function createElectricitySampleProperties(): ElectricityProperty[] {
  const residual: ElectricityProperty = {
    id: "demo-electricity-a", name: "Demo Building A · Main meter",
    strategy: "MAIN_TENANT_RESIDUAL", status: "active",
    tenants: [
      { id: "demo-a-main", name: "Demo Unit A1 (main)", isMainMeterHolder: true, startingReading: null },
      { id: "demo-a-sub", name: "Demo Unit A2 (submeter)", isMainMeterHolder: false, startingReading: 100 },
    ],
    periods: [],
  };
  const aSeptember = calculatePeriod(residual, {
    id: "demo-a-sep", month: "2026-09", totalBillPhp: 1000, totalKwh: 100,
    readings: { "demo-a-sub": 140 }, notes: "Fictional archived example: both tenants paid.",
  });
  residual.periods.push({ ...aSeptember, status: "archive",
    lines: aSeptember.lines.map((line) => ({ ...line, paymentStatus: "PAID" })) });
  const aOctober = calculatePeriod(residual, {
    id: "demo-a-oct", month: "2026-10", totalBillPhp: 1229.02, totalKwh: 115.3,
    readings: { "demo-a-sub": 204.7 }, notes: "Check: ₱689.66 submeter + ₱539.36 main = ₱1,229.02.",
  });
  residual.periods.push({ ...aOctober, lines: aOctober.lines.map((line) =>
    ({ ...line, paymentStatus: line.tenantId === "demo-a-main" ? "PARTIAL" : "PAID" })) });

  const shared: ElectricityProperty = {
    id: "demo-electricity-b", name: "Demo Building B · Shared loss",
    strategy: "SHARED_LOSS_SPLIT", status: "active",
    tenants: [
      { id: "demo-b-1", name: "Demo Unit B1", isMainMeterHolder: false, startingReading: 100 },
      { id: "demo-b-2", name: "Demo Unit B2", isMainMeterHolder: false, startingReading: 100 },
      { id: "demo-b-3", name: "Demo Unit B3", isMainMeterHolder: false, startingReading: 100 },
    ],
    periods: [],
  };
  const bSeptember = calculatePeriod(shared, {
    id: "demo-b-sep", month: "2026-09", totalBillPhp: 1350, totalKwh: 200,
    readings: { "demo-b-1": 150, "demo-b-2": 110, "demo-b-3": 180 },
    notes: "Fictional paid example; shared loss is spread proportionally.",
  });
  shared.periods.push({ ...bSeptember,
    lines: bSeptember.lines.map((line) => ({ ...line, paymentStatus: "PAID" })) });
  const bOctober = calculatePeriod(shared, {
    id: "demo-b-oct", month: "2026-10", totalBillPhp: 2000.55, totalKwh: 238.6,
    readings: { "demo-b-1": 233.1, "demo-b-2": 119.02, "demo-b-3": 291.7 },
    notes: "Fictional example featuring paid, partial, and unpaid tenants.",
  });
  shared.periods.push({ ...bOctober, lines: bOctober.lines.map((line, i) =>
    ({ ...line, paymentStatus: (["PAID", "PARTIAL", "UNPAID"] as PaymentStatus[])[i] })) });

  const archived: ElectricityProperty = {
    id: "demo-electricity-archived", name: "Demo Archived Property",
    strategy: "MAIN_TENANT_RESIDUAL", status: "archive",
    tenants: [
      { id: "demo-archive-main", name: "Demo Main", isMainMeterHolder: true, startingReading: null },
      { id: "demo-archive-sub", name: "Demo Submeter", isMainMeterHolder: false, startingReading: 50 },
    ],
    periods: [],
  };
  const oldBill = calculatePeriod(archived, {
    id: "demo-archive-bill", month: "2026-08", totalBillPhp: 895.75, totalKwh: 90,
    readings: { "demo-archive-sub": 80 }, notes: "Historical example; restore the property to review actions.",
  });
  archived.periods.push({ ...oldBill, lines: oldBill.lines.map((line) =>
    ({ ...line, paymentStatus: "PAID" })) });

  const trashed: ElectricityProperty = {
    id: "demo-electricity-bin", name: "Demo Property in Bin",
    strategy: "SHARED_LOSS_SPLIT", status: "bin",
    tenants: [
      { id: "demo-bin-one", name: "Demo Tenant 1", isMainMeterHolder: false, startingReading: 0 },
      { id: "demo-bin-two", name: "Demo Tenant 2", isMainMeterHolder: false, startingReading: 0 },
    ],
    periods: [],
  };
  return [residual, shared, archived, trashed];
}
