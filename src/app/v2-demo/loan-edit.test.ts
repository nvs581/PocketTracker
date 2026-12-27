import { describe, expect, it } from "vitest";
import { scheduleStartAfterEdit, validateLoanEdit } from "./loan-edit";

describe("Editing existing V2 loans", () => {
  it("allows saving an existing monthly loan as semi-monthly", () => {
    const fields = validateLoanEdit({
      name: "  Jamie Cruz  ",
      middleman: "  Mel  ",
      paymentFrequency: "semi_monthly",
    });
    expect(fields).toEqual({
      name: "Jamie Cruz",
      middleman: "Mel",
      paymentFrequency: "semi_monthly",
    });
    expect(scheduleStartAfterEdit("monthly", undefined, fields.paymentFrequency, "2026-11-15"))
      .toBe("2026-11-15");
  });

  it("preserves existing semi-monthly schedule when only descriptive details change", () => {
    expect(scheduleStartAfterEdit(
      "semi_monthly", "2026-11-01", "semi_monthly", "2026-11-15",
    )).toBe("2026-11-01");
  });

  it("clears the semi-monthly start when switching back to monthly", () => {
    expect(scheduleStartAfterEdit(
      "semi_monthly", "2026-11-01", "monthly", "2026-11-15",
    )).toBeUndefined();
  });

  it("accepts empty optional middleman without changing the loan financial fields", () => {
    expect(validateLoanEdit({
      name: "Existing loan", middleman: "  ", paymentFrequency: "monthly",
    })).toEqual({ name: "Existing loan", middleman: "", paymentFrequency: "monthly" });
  });

  it("rejects invalid names, unexpectedly long names, and consolidation marker names", () => {
    expect(() => validateLoanEdit({ name: "   ", middleman: "", paymentFrequency: "monthly" })).toThrow();
    expect(() => validateLoanEdit({ name: "a".repeat(101), middleman: "", paymentFrequency: "monthly" })).toThrow();
    expect(() => validateLoanEdit({ name: "[Consolidated] Sample", middleman: "", paymentFrequency: "monthly" })).toThrow();
    expect(() => validateLoanEdit({ name: "Valid", middleman: "a".repeat(101), paymentFrequency: "monthly" })).toThrow();
  });

  it("rejects invalid frequency input instead of silently altering the schedule", () => {
    expect(() => validateLoanEdit({ name: "Valid", middleman: "", paymentFrequency: "weekly" })).toThrow();
    expect(() => validateLoanEdit({ name: "Valid", middleman: "", paymentFrequency: undefined })).toThrow();
    expect(() => validateLoanEdit(null)).toThrow();
  });
});
