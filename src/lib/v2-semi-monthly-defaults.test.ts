import { describe, expect, it } from "vitest";
import { recurringDefaultAllocationAmount as allocate } from "./v2-semi-monthly-defaults";

const first = { salaryType: "employed", frequency: "bi-monthly", period: "first" };
const second = { ...first, period: "second" };

describe("opt-in recurring-default split for PH Employer payroll", () => {
  it("divides a selected monthly default across the two pay periods", () => {
    expect(allocate(20000, true, first)).toBe(10000);
    expect(allocate(20000, true, second)).toBe(10000);
    expect(allocate(20000, true, first) + allocate(20000, true, second)).toBe(20000);
  });

  it("preserves odd centavos across the month", () => {
    expect(allocate(100.01, true, first)).toBe(50);
    expect(allocate(100.01, true, second)).toBe(50.01);
    expect(allocate(0.01, true, first)).toBe(0);
    expect(allocate(0.01, true, second)).toBe(0.01);
  });

  it("does not split existing defaults unless enabled individually", () => {
    expect(allocate(20000, false, first)).toBe(20000);
    expect(allocate(20000, undefined, second)).toBe(20000);
  });

  it("leaves monthly payroll and freelance amounts unchanged", () => {
    expect(allocate(20000, true, { ...first, frequency: "monthly" })).toBe(20000);
    expect(allocate(20000, true, { ...first, salaryType: "freelance" })).toBe(20000);
  });

  it("uses the salary period, not the receipt date, to split", () => {
    // October second-half pay can be received in early November.
    expect(allocate(20000, true, { ...second })).toBe(10000);
  });

  it("does not consume an invalid half as an arbitrary first-half allocation", () => {
    expect(allocate(20000, true, { ...first, period: "unknown" })).toBe(20000);
  });
});
