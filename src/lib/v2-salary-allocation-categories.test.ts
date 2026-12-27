import { describe, expect, it } from "vitest";
import {
  recurringAllocationCategory,
  visibleSalaryAllocationCategory,
} from "./v2-salary-allocation-categories";

describe("Salary recurring allocation categories", () => {
  it.each([
    ["goals", "emergency", "Savings"],
    ["goals", "education", "Savings"],
    ["goals", "investment", "Savings"],
    ["bills", "internet", "Internet"],
    ["bills", "electricity", "Electricity"],
    ["bills", "water", "Others"],
    ["bills", "gas", "Others"],
    ["bills", "insurance", "Others"],
    ["bills", "subscription", "Others"],
    ["bills", "other", "Others"],
  ] as const)("maps %s / %s to the %s tab", (section, subtype, expected) => {
    expect(recurringAllocationCategory(section, subtype)).toBe(expected);
  });

  const savedDefaults = [
    { name: "Emergency fund", category: "Savings", section: "goals" as const, subtype: "emergency" },
    { name: "Monthly internet", category: "Internet", section: "bills" as const, subtype: "internet" },
    { name: "Power bill", category: "Electricity", section: "bills" as const, subtype: "electricity" },
    { name: "Water bill", category: "Others", section: "bills" as const, subtype: "water" },
  ];

  it("shows previously saved named savings goals in Savings", () => {
    expect(visibleSalaryAllocationCategory(
      { category: "Emergency fund", destination: "Emergency fund", notes: "Savings Goal" },
      savedDefaults,
    )).toBe("Savings");
  });

  it("shows legacy named internet and electricity bills in their tabs", () => {
    expect(visibleSalaryAllocationCategory(
      { category: "Monthly internet", destination: "Monthly internet", notes: "Bills & Subscriptions" },
      savedDefaults,
    )).toBe("Internet");
    expect(visibleSalaryAllocationCategory(
      { category: "Power bill", destination: "Power bill", notes: "Bills & Subscriptions" },
      savedDefaults,
    )).toBe("Electricity");
  });

  it("places miscellaneous or deleted recurring items in Others", () => {
    expect(visibleSalaryAllocationCategory(
      { category: "Water bill", notes: "Bills & Subscriptions" }, savedDefaults,
    )).toBe("Others");
    expect(visibleSalaryAllocationCategory(
      { category: "Deleted recurring bill", notes: "Bills & Subscriptions" }, [],
    )).toBe("Others");
    expect(visibleSalaryAllocationCategory(
      { category: "SSS", notes: "Freelance Defaults" }, [],
    )).toBe("Others");
  });

  it("does not reclassify user-created allocations or canonical categories", () => {
    expect(visibleSalaryAllocationCategory(
      { category: "Loan", notes: "Own loan repayment" }, savedDefaults,
    )).toBe("Loan");
    expect(visibleSalaryAllocationCategory(
      { category: "Custom legacy category", notes: "Manually entered" }, savedDefaults,
    )).toBe("Custom legacy category");
  });

  it("preserves old recurring default notes on pre-fix test records", () => {
    expect(visibleSalaryAllocationCategory(
      { category: "Monthly internet", destination: "Monthly internet", notes: "Recurring default: Monthly internet" },
      savedDefaults,
    )).toBe("Internet");
  });
});
