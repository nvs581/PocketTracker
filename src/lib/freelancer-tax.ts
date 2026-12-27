// Pure, no-persistence calculator for a freelancer's annual BIR income tax
// due, including standard late-filing penalties. Figures follow the
// commonly published BIR schedules (25% surcharge, 12%/yr legal interest,
// tiered compromise penalty) — treat as a planning estimate, not tax advice.

import { TAX_BRACKETS } from "./gov-contributions";

export const SURCHARGE_RATE = 0.25;
export const ANNUAL_INTEREST_RATE = 0.12;

const COMPROMISE_TIERS = [
  { max: 5_000, amount: 1_000 },
  { max: 10_000, amount: 3_000 },
  { max: 20_000, amount: 5_000 },
  { max: 50_000, amount: 10_000 },
  { max: 100_000, amount: 15_000 },
  { max: 500_000, amount: 20_000 },
  { max: Infinity, amount: 50_000 },
] as const;

export function getCompromisePenalty(taxDue: number): number {
  if (taxDue <= 0) return 0;
  return (COMPROMISE_TIERS.find((t) => taxDue <= t.max) ?? COMPROMISE_TIERS[COMPROMISE_TIERS.length - 1])
    .amount;
}

export function computeGraduatedTax(annualTaxable: number): number {
  if (annualTaxable <= 0) return 0;
  const bracket = TAX_BRACKETS.find((b) => annualTaxable > b.min && annualTaxable <= b.max);
  if (!bracket) return 0;
  return bracket.base + (annualTaxable - bracket.min) * bracket.rate;
}

export function computeEightPercentTax(annualGross: number): number {
  return Math.max(0, annualGross - 250_000) * 0.08;
}

export type YearBreakdown = {
  year: number;
  taxDue: number;
  daysLate: number;
  surcharge: number;
  interest: number;
  compromise: number;
  totalDue: number;
  filed: boolean;
};

export function computeYearPenalties(
  taxDue: number,
  dueDate: Date,
  asOfDate: Date,
  filed: boolean
): Omit<YearBreakdown, "year" | "taxDue" | "filed"> {
  if (filed || taxDue <= 0) {
    return { daysLate: 0, surcharge: 0, interest: 0, compromise: 0, totalDue: taxDue };
  }
  const msLate = asOfDate.getTime() - dueDate.getTime();
  const daysLate = Math.max(0, Math.ceil(msLate / (1000 * 60 * 60 * 24)));
  const surcharge = daysLate > 0 ? taxDue * SURCHARGE_RATE : 0;
  const interest = daysLate > 0 ? taxDue * ANNUAL_INTEREST_RATE * (daysLate / 365) : 0;
  const compromise = daysLate > 0 ? getCompromisePenalty(taxDue) : 0;
  return { daysLate, surcharge, interest, compromise, totalDue: taxDue + surcharge + interest + compromise };
}
