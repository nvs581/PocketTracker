export type TenantUsageInput = {
  tenantId: number;
  isMainMeterHolder: boolean;
  kwhUsed: number; // ignored for the main meter holder
};

export type BillingStrategyInput = {
  totalBillPhp: number;
  totalKwh: number;
  tenants: TenantUsageInput[];
};

export type TenantBillResult = {
  tenantId: number;
  kwhUsed: number;
  lossShareKwh: number;
  finalBillPhp: number;
};

// Sheet "89": one tenant IS the main meter and absorbs whatever is left
// after every submeter tenant is billed at rate x their own metered usage.
// No explicit loss line -- any discrepancy between the receipt's total kWh
// and the sum of submeter readings is silently folded into the main
// tenant's bill, undifferentiated from their own usage.
export function calculateMainTenantResidual(input: BillingStrategyInput): TenantBillResult[] {
  const { totalBillPhp, totalKwh, tenants } = input;
  const rate = totalBillPhp / totalKwh;

  const submeterTenants = tenants.filter((t) => !t.isMainMeterHolder);
  const mainTenant = tenants.find((t) => t.isMainMeterHolder);

  const submeterResults = submeterTenants.map((t) => ({
    tenantId: t.tenantId,
    kwhUsed: t.kwhUsed,
    lossShareKwh: 0,
    finalBillPhp: rate * t.kwhUsed,
  }));

  if (!mainTenant) return submeterResults;

  const submeterBillTotal = submeterResults.reduce((sum, r) => sum + r.finalBillPhp, 0);
  const submeterKwhTotal = submeterTenants.reduce((sum, t) => sum + t.kwhUsed, 0);

  const mainResult: TenantBillResult = {
    tenantId: mainTenant.tenantId,
    kwhUsed: totalKwh - submeterKwhTotal, // implied usage, including any line loss
    lossShareKwh: 0,
    finalBillPhp: totalBillPhp - submeterBillTotal,
  };

  return [mainResult, ...submeterResults];
}

// Sheet "88": no main meter holder. Every tenant's bill is inflated by its
// proportional share of the loss (receipt's total kWh minus the sum of what
// every submeter actually measured) -- nobody absorbs it alone. The three
// (or N) final bills reconstitute the original receipt exactly.
export function calculateSharedLossSplit(input: BillingStrategyInput): TenantBillResult[] {
  const { totalBillPhp, totalKwh, tenants } = input;
  const rate = totalBillPhp / totalKwh;
  const measuredKwhTotal = tenants.reduce((sum, t) => sum + t.kwhUsed, 0);
  const lossKwh = totalKwh - measuredKwhTotal;

  return tenants.map((t) => {
    const share = t.kwhUsed / measuredKwhTotal;
    const lossShareKwh = share * lossKwh;
    const actualKwhShare = t.kwhUsed + lossShareKwh;
    return {
      tenantId: t.tenantId,
      kwhUsed: t.kwhUsed,
      lossShareKwh,
      finalBillPhp: actualKwhShare * rate,
    };
  });
}

export function calculateBill(
  strategy: "MAIN_TENANT_RESIDUAL" | "SHARED_LOSS_SPLIT",
  input: BillingStrategyInput
): TenantBillResult[] {
  return strategy === "MAIN_TENANT_RESIDUAL"
    ? calculateMainTenantResidual(input)
    : calculateSharedLossSplit(input);
}

export function toCentavos(php: number): number {
  return Math.round(php * 100);
}

export function centavosToPhp(centavos: number): number {
  return centavos / 100;
}
