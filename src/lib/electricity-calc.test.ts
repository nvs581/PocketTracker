import { describe, expect, it } from "vitest";
import { calculateMainTenantResidual, calculateSharedLossSplit, toCentavos, centavosToPhp } from "./electricity-calc";

// Fixtures transcribed by hand from docs/Copy of Money Tracker.xlsx, verifying
// the formulas against the sheet's own computed cells before trusting them.

describe("calculateMainTenantResidual", () => {
  // Sheet "Electricity Bill -89", row 5 (December): B(prev)=4744.4, B(curr)=4809.1,
  // C=64.7, D=1229.02, E=115.3, G=689.6582307, H=539.3617693.
  it("matches sheet 89's December row exactly", () => {
    const result = calculateMainTenantResidual({
      totalBillPhp: 1229.02,
      totalKwh: 115.3,
      tenants: [
        { tenantId: 1, isMainMeterHolder: true, kwhUsed: 0 },
        { tenantId: 2, isMainMeterHolder: false, kwhUsed: 64.7 },
      ],
    });

    const submeter = result.find((r) => r.tenantId === 2)!;
    const main = result.find((r) => r.tenantId === 1)!;

    expect(submeter.finalBillPhp).toBeCloseTo(689.6582307, 6);
    expect(submeter.lossShareKwh).toBe(0);
    expect(main.finalBillPhp).toBeCloseTo(539.3617693, 6);
    expect(main.lossShareKwh).toBe(0);

    // the two bills must reconstitute the receipt exactly (no explicit loss line)
    expect(submeter.finalBillPhp + main.finalBillPhp).toBeCloseTo(1229.02, 6);
  });

  it("generalizes to more than one submeter tenant (N > sheet's fixed 2)", () => {
    const result = calculateMainTenantResidual({
      totalBillPhp: 1000,
      totalKwh: 100,
      tenants: [
        { tenantId: 1, isMainMeterHolder: true, kwhUsed: 0 },
        { tenantId: 2, isMainMeterHolder: false, kwhUsed: 30 },
        { tenantId: 3, isMainMeterHolder: false, kwhUsed: 20 },
      ],
    });

    const rate = 1000 / 100;
    const t2 = result.find((r) => r.tenantId === 2)!;
    const t3 = result.find((r) => r.tenantId === 3)!;
    const main = result.find((r) => r.tenantId === 1)!;

    expect(t2.finalBillPhp).toBeCloseTo(rate * 30, 6);
    expect(t3.finalBillPhp).toBeCloseTo(rate * 20, 6);
    expect(main.finalBillPhp).toBeCloseTo(1000 - rate * 30 - rate * 20, 6);
    expect(t2.finalBillPhp + t3.finalBillPhp + main.finalBillPhp).toBeCloseTo(1000, 6);
  });
});

describe("calculateSharedLossSplit", () => {
  // Sheet "Electricity Bill - 88", row 4 (December): B=2000.55, C=238.6,
  // U1 kWh=83.1 (Add=14.18024728, Final=815.6496173),
  // U2 kWh=9.02  (Add=1.539179668, Final=88.53380924),
  // U3 kWh=111.7 (Add=19.06057305, Final=1096.366573),
  // Loss KwH=34.78, Total Bill=2000.55, Match=OK.
  it("matches sheet 88's December row exactly", () => {
    const result = calculateSharedLossSplit({
      totalBillPhp: 2000.55,
      totalKwh: 238.6,
      tenants: [
        { tenantId: 1, isMainMeterHolder: false, kwhUsed: 83.1 },
        { tenantId: 2, isMainMeterHolder: false, kwhUsed: 9.02 },
        { tenantId: 3, isMainMeterHolder: false, kwhUsed: 111.7 },
      ],
    });

    const u1 = result.find((r) => r.tenantId === 1)!;
    const u2 = result.find((r) => r.tenantId === 2)!;
    const u3 = result.find((r) => r.tenantId === 3)!;

    expect(u1.lossShareKwh).toBeCloseTo(14.18024728, 6);
    expect(u1.finalBillPhp).toBeCloseTo(815.6496173, 5);

    expect(u2.lossShareKwh).toBeCloseTo(1.539179668, 6);
    expect(u2.finalBillPhp).toBeCloseTo(88.53380924, 5);

    expect(u3.lossShareKwh).toBeCloseTo(19.06057305, 6);
    expect(u3.finalBillPhp).toBeCloseTo(1096.366573, 5);

    const totalLossKwh = u1.lossShareKwh + u2.lossShareKwh + u3.lossShareKwh;
    expect(totalLossKwh).toBeCloseTo(34.78, 5);

    // "Match?" check: the final bills must reconstitute the receipt exactly
    const totalFinal = u1.finalBillPhp + u2.finalBillPhp + u3.finalBillPhp;
    expect(totalFinal).toBeCloseTo(2000.55, 5);
  });

  it("generalizes to more than the sheet's fixed 3 units", () => {
    const result = calculateSharedLossSplit({
      totalBillPhp: 500,
      totalKwh: 55,
      tenants: [
        { tenantId: 1, isMainMeterHolder: false, kwhUsed: 10 },
        { tenantId: 2, isMainMeterHolder: false, kwhUsed: 10 },
        { tenantId: 3, isMainMeterHolder: false, kwhUsed: 10 },
        { tenantId: 4, isMainMeterHolder: false, kwhUsed: 20 },
      ],
    });

    // even split of usage among the first three, double for the fourth
    const totalFinal = result.reduce((sum, r) => sum + r.finalBillPhp, 0);
    expect(totalFinal).toBeCloseTo(500, 6);
    expect(result[3].finalBillPhp).toBeCloseTo(result[0].finalBillPhp * 2, 6);
  });

  it("allocates zero loss when measured kWh equals the receipt's total", () => {
    const result = calculateSharedLossSplit({
      totalBillPhp: 300,
      totalKwh: 30,
      tenants: [
        { tenantId: 1, isMainMeterHolder: false, kwhUsed: 10 },
        { tenantId: 2, isMainMeterHolder: false, kwhUsed: 20 },
      ],
    });

    for (const r of result) expect(r.lossShareKwh).toBeCloseTo(0, 9);
    expect(result[0].finalBillPhp).toBeCloseTo(100, 6);
    expect(result[1].finalBillPhp).toBeCloseTo(200, 6);
  });
});

describe("centavos helpers", () => {
  it("round-trip and round to the nearest centavo", () => {
    expect(toCentavos(689.6582307)).toBe(68966);
    expect(centavosToPhp(68966)).toBeCloseTo(689.66, 6);
    expect(toCentavos(1.006)).toBe(101); // rounds up, doesn't truncate
  });
});
