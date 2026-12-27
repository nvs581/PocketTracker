// Pure, no-persistence calculators for Philippine government contributions
// and withholding tax. Ported from the reference app (NOTES.md §5.3).

export const DEFAULT_SSS_EE_RATE = 0.045;
export const SSS_ER_RATE = 0.095;

export const DEFAULT_PHILHEALTH_EE_RATE = 0.025;
export const PHILHEALTH_ER_RATE = 0.025;
export const PHILHEALTH_FLOOR = 10_000;
export const PHILHEALTH_CEILING = 100_000;

export const DEFAULT_PAGIBIG_EE_RATE = 0.02;
export const PAGIBIG_ER_RATE = 0.02;
export const PAGIBIG_EE_MAX = 100;
export const PAGIBIG_ER_MAX = 100;
export const PAGIBIG_MIN_SALARY = 1_500;

export const TAX_BRACKETS = [
  { min: 0, max: 250_000, base: 0, rate: 0 },
  { min: 250_000, max: 400_000, base: 0, rate: 0.15 },
  { min: 400_000, max: 800_000, base: 22_500, rate: 0.2 },
  { min: 800_000, max: 2_000_000, base: 102_500, rate: 0.25 },
  { min: 2_000_000, max: 8_000_000, base: 402_500, rate: 0.3 },
  { min: 8_000_000, max: Infinity, base: 2_202_500, rate: 0.35 },
] as const;

export function getSSSMSC(gross: number): number {
  if (gross <= 0) return 0;
  if (gross <= 4_250) return 4_250;
  if (gross >= 34_750) return 35_000;
  return 4_250 + Math.ceil((gross - 4_250) / 500) * 500;
}

export function computeSSS(gross: number, eeRate: number = DEFAULT_SSS_EE_RATE) {
  const msc = getSSSMSC(gross);
  return { msc, employeeShare: msc * eeRate, employerShare: msc * SSS_ER_RATE };
}

export function getSSS(gross: number) {
  return computeSSS(gross);
}

export function computePhilHealth(gross: number, eeRate: number = DEFAULT_PHILHEALTH_EE_RATE) {
  const base = Math.min(Math.max(gross, PHILHEALTH_FLOOR), PHILHEALTH_CEILING);
  return { base, employeeShare: base * eeRate, employerShare: base * PHILHEALTH_ER_RATE };
}

export function getPhilHealth(gross: number) {
  return computePhilHealth(gross);
}

export function computePagIBIG(gross: number, eeRate: number = DEFAULT_PAGIBIG_EE_RATE) {
  if (gross < PAGIBIG_MIN_SALARY) {
    return { employeeShare: gross * 0.01, employerShare: 0 };
  }
  return {
    employeeShare: Math.min(gross * eeRate, PAGIBIG_EE_MAX),
    employerShare: Math.min(gross * PAGIBIG_ER_RATE, PAGIBIG_ER_MAX),
  };
}

export function getPagIBIG(gross: number) {
  return computePagIBIG(gross);
}

export function getWithholdingTax(annualTaxable: number) {
  const bracket = TAX_BRACKETS.find((b) => annualTaxable > b.min && annualTaxable <= b.max) ??
    (annualTaxable <= 0 ? TAX_BRACKETS[0] : null);
  if (!bracket) return { tax: 0, bracket: null, excess: 0 };
  const excess = annualTaxable - bracket.min;
  return { tax: bracket.base + excess * bracket.rate, bracket, excess };
}
