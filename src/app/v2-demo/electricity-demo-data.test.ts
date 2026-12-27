import { describe, expect, it } from "vitest";
import {
  calculatePeriod, createElectricitySampleProperties, latestReading, readElectricity, saveElectricity,
  reconcileElectricityPeriod, correctElectricityReceipt,
  type ElectricityProperty,
} from "./electricity-demo-data";

const residual: ElectricityProperty = {
  id: "p1", name: "Example building", strategy: "MAIN_TENANT_RESIDUAL",
  tenants: [
    { id: "main", name: "Main", isMainMeterHolder: true, startingReading: null },
    { id: "sub", name: "Submeter", isMainMeterHolder: false, startingReading: 100 },
  ],
  periods: [],
};
const shared: ElectricityProperty = {
  id: "p2", name: "Shared building", strategy: "SHARED_LOSS_SPLIT",
  tenants: [
    { id: "a", name: "Unit A", isMainMeterHolder: false, startingReading: 100 },
    { id: "b", name: "Unit B", isMainMeterHolder: false, startingReading: 100 },
    { id: "c", name: "Unit C", isMainMeterHolder: false, startingReading: 100 },
  ],
  periods: [],
};
describe("V2 electricity billing", () => {
  it("matches the existing residual method and maintains exact peso totals", () => {
    const result = calculatePeriod(residual, {
      id: "bill1", month: "2026-10", totalBillPhp: 1229.02,
      totalKwh: 115.3, readings: { sub: 164.7 },
    });
    expect(result.lines.find((line) => line.tenantId === "sub")?.amountCentavos).toBe(68966);
    expect(result.lines.reduce((sum, line) => sum + line.amountCentavos, 0)).toBe(122902);
    expect(result.lines.every((line) => line.paymentStatus === "UNPAID")).toBe(true);
  });
  it("applies proportional loss and assigns centavo rounding difference", () => {
    const result = calculatePeriod(shared, {
      id: "bill2", month: "2026-10", totalBillPhp: 2000.55, totalKwh: 238.6,
      readings: { a: 183.1, b: 109.02, c: 211.7 },
    });
    expect(result.lines.reduce((sum, line) => sum + line.amountCentavos, 0)).toBe(200055);
    expect(result.lines.find((line) => line.tenantId === "a")?.amountCentavos).toBe(81565);
    expect(result.lines.every((line) => line.lossShareKwh > 0)).toBe(true);
  });
  it("uses the previous month reading and rejects decreasing meter values", () => {
    const period = calculatePeriod(residual, {
      id: "bill1", month: "2026-09", totalBillPhp: 1000,
      totalKwh: 100, readings: { sub: 140 },
    });
    const withHistory = { ...residual, periods: [period] };
    expect(latestReading(withHistory, "sub")).toBe(140);
    expect(() => calculatePeriod(withHistory, {
      id: "bill2", month: "2026-10", totalBillPhp: 1000,
      totalKwh: 100, readings: { sub: 139 },
    })).toThrow(/previous readings/);
    expect(() => calculatePeriod(withHistory, {
      id: "bill2", month: "2026-08", totalBillPhp: 1000,
      totalKwh: 100, readings: { sub: 150 },
    })).toThrow(/in order/);
  });
  it("rejects invalid input and zero shared usage instead of showing NaN", () => {
    expect(() => calculatePeriod(shared, {
      id: "z", month: "2026-11", totalBillPhp: 100, totalKwh: 100,
      readings: { a: 100, b: 100, c: 100 },
    })).toThrow(/At least one/);
    expect(() => calculatePeriod(residual, {
      id: "z", month: "2026-11", totalBillPhp: 100, totalKwh: 30,
      readings: { sub: 150 },
    })).toThrow(/exceeds/);
  });
  it("provides consistent nonpersonal fixtures for active, archived and binned properties", () => {
    const properties = createElectricitySampleProperties();
    expect(properties).toHaveLength(4);
    expect(properties.filter((p) => p.status === "active")).toHaveLength(2);
    expect(properties.map((p) => p.strategy)).toContain("MAIN_TENANT_RESIDUAL");
    expect(properties.map((p) => p.strategy)).toContain("SHARED_LOSS_SPLIT");
    expect(properties.some((p) => p.status === "archive")).toBe(true);
    expect(properties.some((p) => p.status === "bin")).toBe(true);
    for (const property of properties) {
      for (const period of property.periods) {
        expect(period.lines.reduce((sum, line) => sum + line.amountCentavos, 0)).toBe(period.totalBillCentavos);
      }
    }
    const october = properties[0].periods.find((period) => period.month === "2026-10");
    expect(october?.lines.find((line) => line.tenantId === "demo-a-sub")?.amountCentavos).toBe(68966);
    expect(october?.lines.find((line) => line.tenantId === "demo-a-main")?.amountCentavos).toBe(53936);
    expect(latestReading(properties[0], "demo-a-sub")).toBe(204.7);
    expect(readElectricity(JSON.stringify(properties))).toEqual(properties);
  });
  it("shows the original before-adjustment, shared-loss and receipt-match totals", () => {
    const properties = createElectricitySampleProperties();
    const buildingB = properties.find((property) => property.id === "demo-electricity-b")!;
    const october = buildingB.periods.find((period) => period.month === "2026-10")!;
    const original = JSON.stringify(october);
    const totals = reconcileElectricityPeriod(october);
    expect(totals.measuredKwh).toBeCloseTo(203.82, 2);
    expect(totals.lossKwh).toBeCloseTo(34.78, 2);
    expect(totals.baseBillCentavos + totals.lossCentavos).toBe(200055);
    expect(totals.finalBillCentavos).toBe(200055);
    expect(totals.matchesReceipt).toBe(true);
    expect(totals.differenceCentavos).toBe(0);
    expect(totals.lines[0].actualKwhShareKwh).toBeCloseTo(
      october.lines[0].usageKwh + october.lines[0].lossShareKwh, 6
    );
    expect(JSON.stringify(october)).toBe(original);
    expect(reconcileElectricityPeriod({
      ...october, lines: october.lines.map((line, i) =>
        i === 0 ? { ...line, amountCentavos: line.amountCentavos - 1 } : line
      ),
    }).matchesReceipt).toBe(false);
  });

  it("corrects a residual receipt without changing readings or payment status", () => {
    const original = calculatePeriod(residual, {
      id: "bill1", month: "2026-10", totalBillPhp: 1229.02, totalKwh: 115.3,
      readings: { sub: 164.7 }, paymentMethod: "Online", onlineProvider: "GCash",
    });
    const paid = { ...original, lines: original.lines.map((line) => ({
      ...line, paymentStatus: "PAID" as const,
    })) };
    const changed = correctElectricityReceipt({ ...residual, periods: [paid] }, paid.id, {
      totalBillPhp: 1500.33, totalKwh: 135.3, paymentMethod: "Physical", onlineProvider: "",
    });
    expect(changed.readings).toEqual(original.readings);
    expect(changed.lines.every((line) => line.paymentStatus === "PAID")).toBe(true);
    expect(changed.lines.reduce((sum, line) => sum + line.amountCentavos, 0)).toBe(150033);
    expect(changed.paymentMethod).toBe("Physical");
    expect(changed.onlineProvider).toBe("");
    expect(() => correctElectricityReceipt({ ...residual, periods: [paid] }, paid.id, {
      totalBillPhp: 1500, totalKwh: 20, paymentMethod: "Physical", onlineProvider: "",
    })).toThrow(/less than saved/);
  });
  it("reconciles edited shared-loss receipts to the centavo", () => {
    const original = calculatePeriod(shared, {
      id: "bill2", month: "2026-10", totalBillPhp: 2000.55, totalKwh: 238.6,
      readings: { a: 183.1, b: 109.02, c: 211.7 },
    });
    const changed = correctElectricityReceipt({ ...shared, periods: [original] }, original.id, {
      totalBillPhp: 1999.99, totalKwh: 250, paymentMethod: "Online", onlineProvider: "GCash",
    });
    expect(changed.lines.reduce((sum, line) => sum + line.amountCentavos, 0)).toBe(199999);
    expect(changed.readings).toEqual(original.readings);
    expect(changed.onlineProvider).toBe("GCash");
  });

  it("persists with readback and rejects corrupt data", () => {
    let raw: string | null = null;
    const storage = {
      setItem: (_key: string, value: string) => { raw = value; },
      getItem: () => raw,
    };
    saveElectricity(storage, [shared]);
    expect(readElectricity(raw)).toEqual([shared]);
    expect(() => readElectricity('{"invalid":true}')).toThrow();
  });
});
