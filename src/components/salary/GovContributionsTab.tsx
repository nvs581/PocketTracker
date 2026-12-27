"use client";

import { useMemo, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { formatCurrency } from "@/lib/format";
import {
  computePagIBIG,
  computePhilHealth,
  computeSSS,
  getWithholdingTax,
} from "@/lib/gov-contributions";
import { computeEightPercentTax } from "@/lib/freelancer-tax";

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";
const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1";

function parseTimeToHour(value: string): number | null {
  const [h, m] = value.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h + m / 60;
}

export default function GovContributionsTab() {
  const [grossSalary, setGrossSalary] = useState(25000);
  const [frequency, setFrequency] = useState<"monthly" | "semi-monthly">("semi-monthly");
  const [nonTaxableBonus, setNonTaxableBonus] = useState(0);
  const [isFreelancer, setIsFreelancer] = useState(false);
  const [taxMethod, setTaxMethod] = useState<"graduated" | "8_percent">("8_percent");

  const [showNsd, setShowNsd] = useState(false);
  const [nsdStart, setNsdStart] = useState("22:00");
  const [nsdEnd, setNsdEnd] = useState("06:00");
  const [nsdPercent, setNsdPercent] = useState(10);
  const [nsdWorkingDays, setNsdWorkingDays] = useState(22);

  const periodsPerMonth = frequency === "monthly" ? 1 : 2;
  const monthlyGross = grossSalary * periodsPerMonth;

  const result = useMemo(() => {
    const sss = computeSSS(monthlyGross);
    const philhealth = computePhilHealth(monthlyGross);
    const pagibig = computePagIBIG(monthlyGross);

    const annualGross = monthlyGross * 12;
    const annualEeContributions = (sss.employeeShare + philhealth.employeeShare + pagibig.employeeShare) * 12;
    const exemptBonus = Math.min(nonTaxableBonus, 90_000);

    let annualTax: number;
    if (isFreelancer && taxMethod === "8_percent") {
      annualTax = computeEightPercentTax(annualGross);
    } else {
      const annualTaxable = Math.max(0, annualGross - annualEeContributions - exemptBonus);
      annualTax = getWithholdingTax(annualTaxable).tax;
    }

    const periodTax = annualTax / 12 / periodsPerMonth;
    const periodSss = sss.employeeShare / periodsPerMonth;
    const periodPhilhealth = philhealth.employeeShare / periodsPerMonth;
    const periodPagibig = pagibig.employeeShare / periodsPerMonth;
    const periodDeductions = periodSss + periodPhilhealth + periodPagibig + periodTax;
    const netPay = grossSalary - periodDeductions;

    const employerSharePerPeriod =
      (sss.employerShare + philhealth.employerShare + pagibig.employerShare) / periodsPerMonth;
    const employerCost = grossSalary + employerSharePerPeriod;

    return {
      sss,
      philhealth,
      pagibig,
      annualTax,
      periodTax,
      periodSss,
      periodPhilhealth,
      periodPagibig,
      periodDeductions,
      netPay,
      employerCost,
      takeHomeRate: grossSalary > 0 ? (netPay / grossSalary) * 100 : 0,
    };
  }, [monthlyGross, grossSalary, nonTaxableBonus, isFreelancer, taxMethod, periodsPerMonth]);

  const nsdResult = useMemo(() => {
    const startHour = parseTimeToHour(nsdStart);
    const endHour = parseTimeToHour(nsdEnd);
    if (startHour === null || endHour === null) return null;
    const hoursPerNight = endHour > startHour ? endHour - startHour : 24 - startHour + endHour;
    const hourlyRate = monthlyGross / (22 * 8);
    const pay = hourlyRate * (nsdPercent / 100) * hoursPerNight * nsdWorkingDays;
    return { hoursPerNight, hourlyRate, pay };
  }, [nsdStart, nsdEnd, nsdPercent, nsdWorkingDays, monthlyGross]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Gross Salary (per period)</label>
            <input
              type="number"
              value={grossSalary}
              onChange={(e) => setGrossSalary(parseFloat(e.target.value) || 0)}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Payroll Frequency</label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as "monthly" | "semi-monthly")}
              className={inputClass}
            >
              <option value="monthly">Monthly</option>
              <option value="semi-monthly">Semi-monthly</option>
            </select>
          </div>
          <div>
            <label className={labelClass}>Non-taxable Bonus (annual)</label>
            <input
              type="number"
              value={nonTaxableBonus}
              onChange={(e) => setNonTaxableBonus(parseFloat(e.target.value) || 0)}
              className={inputClass}
            />
            <p className="text-xs text-slate-400 mt-1">Capped at ₱90,000 de minimis exemption</p>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 pb-2">
              <input
                type="checkbox"
                checked={isFreelancer}
                onChange={(e) => setIsFreelancer(e.target.checked)}
                className="rounded border-slate-300 dark:border-slate-600 text-indigo-600 focus:ring-indigo-500"
              />
              I&apos;m a freelancer
            </label>
          </div>
        </div>

        {isFreelancer && (
          <div>
            <label className={labelClass}>Tax Method</label>
            <div className="flex gap-2">
              {(
                [
                  ["8_percent", "8% Optional"],
                  ["graduated", "Graduated"],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setTaxMethod(v)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    taxMethod === v
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowNsd((v) => !v)}
          className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          {showNsd ? "Hide" : "Show"} Night Shift Differential
        </button>

        {showNsd && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-lg bg-slate-50 dark:bg-slate-900/40 p-3">
            <div>
              <label className={labelClass}>Shift Start</label>
              <input type="time" value={nsdStart} onChange={(e) => setNsdStart(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Shift End</label>
              <input type="time" value={nsdEnd} onChange={(e) => setNsdEnd(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>NSD %</label>
              <input
                type="number"
                value={nsdPercent}
                onChange={(e) => setNsdPercent(parseFloat(e.target.value) || 0)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Working Days</label>
              <input
                type="number"
                value={nsdWorkingDays}
                onChange={(e) => setNsdWorkingDays(parseFloat(e.target.value) || 0)}
                className={inputClass}
              />
            </div>
            {nsdResult && (
              <div className="col-span-2 sm:col-span-4 text-sm text-slate-600 dark:text-slate-300">
                {nsdResult.hoursPerNight.toFixed(1)} hrs/night × {formatCurrency(nsdResult.hourlyRate)}/hr ×{" "}
                {nsdPercent}% × {nsdWorkingDays} days ={" "}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(nsdResult.pay)}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="Base Salary" value={formatCurrency(grossSalary)} accent="indigo" />
        <StatCard
          label={isFreelancer ? "Contributions + Tax" : "Deductions"}
          value={formatCurrency(result.periodDeductions)}
          accent="rose"
        />
        <StatCard label="Net Pay" value={formatCurrency(result.netPay)} accent="emerald" />
        <StatCard
          label={isFreelancer ? "Take-home Rate" : "Employer Cost"}
          value={isFreelancer ? `${result.takeHomeRate.toFixed(1)}%` : formatCurrency(result.employerCost)}
          accent="amber"
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden">
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-left text-xs uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3 text-right">Employee Share</th>
              <th className="px-4 py-3 text-right">Employer Share</th>
            </tr>
          </thead>
          <tbody>
            {[
              ["SSS", result.periodSss, result.sss.employerShare / periodsPerMonth],
              ["PhilHealth", result.periodPhilhealth, result.philhealth.employerShare / periodsPerMonth],
              ["Pag-IBIG", result.periodPagibig, result.pagibig.employerShare / periodsPerMonth],
              ["Withholding Tax", result.periodTax, 0],
            ].map(([label, ee, er]) => (
              <tr key={label as string} className="border-b border-slate-100 dark:border-slate-700/50 last:border-0">
                <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{label}</td>
                <td className="px-4 py-3 text-right font-medium">{formatCurrency(ee as number)}</td>
                <td className="px-4 py-3 text-right text-slate-500 dark:text-slate-400">
                  {er ? formatCurrency(er as number) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
