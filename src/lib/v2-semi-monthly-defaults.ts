/**
 * A recurring default stores its full monthly amount. Opted-in PH Employer
 * semi-monthly records allocate one half per pay period; other income types
 * and monthly payroll retain the full amount.
 *
 * Work in centavos so odd centavos are preserved across both halves.
 */
export function recurringDefaultAllocationAmount(
  fullAmount: number,
  splitForSemiMonthly: boolean | undefined,
  salary: { salaryType: string; frequency: string; period: string },
): number {
  if (!splitForSemiMonthly || salary.salaryType !== "employed" ||
      salary.frequency !== "bi-monthly" ||
      (salary.period !== "first" && salary.period !== "second")) {
    return fullAmount;
  }
  const centavos = Math.round(fullAmount * 100);
  const firstHalf = Math.floor(centavos / 2);
  return (salary.period === "first" ? firstHalf : centavos - firstHalf) / 100;
}
