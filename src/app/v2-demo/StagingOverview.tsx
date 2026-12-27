"use client";

import { useState } from "react";

export type OverviewActivity = {
  id: string; name: string; detail: string; amount: number;
  sign: "+" | "−"; letter: string; tone: string;
};
export type V2StagingOverview = {
  bankTotal: number;
  salaryTotal: number;
  expenseTotal: number;
  outstandingTotal: number;
  activeLoans: number;
  activeProperties: number;
  months: { month: string; income: number; expenses: number }[];
  funds: { id: number; name: string; goal: number; deposited: number; held: number }[];
  activity: OverviewActivity[];
};
type ModuleId = "money-lent" | "salary" | "funds" | "electricity" | "allowance";
const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
const shortMoney = (value: number) => value >= 1000 ? `${Math.round(value / 1000)}k` : String(Math.round(value));

function CashFlowChart({ months }: { months: V2StagingOverview["months"] }) {
  const max = Math.max(1, ...months.map((m) => Math.max(m.income, m.expenses)));
  const cap = Math.ceil(max / 1000) * 1000 || max;
  const points = (key: "income" | "expenses") =>
    months.map((month, i) => ({
      x: 24 + i * 572 / Math.max(1, months.length - 1),
      y: 202 - month[key] / cap * 172,
    }));
  const path = (key: "income" | "expenses") =>
    points(key).map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const income = path("income");
  return <div className="buta-chart">
    <svg viewBox="0 0 620 228" role="img" aria-label={"Actual monthly income and expenses from the past " + months.length + " months"}>
      <defs>
        <linearGradient id="stagingIncomeFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity=".22"/>
          <stop offset="100%" stopColor="#f97316" stopOpacity="0"/>
        </linearGradient>
      </defs>
      {[30, 87, 145, 202].map((y, i) => <g key={y}>
        <line x1="24" y1={y} x2="596" y2={y} stroke="currentColor" className="buta-gridline" strokeDasharray="4 5"/>
        <text x="3" y={y + 4} className="buta-y-label">{shortMoney(cap * (3 - i) / 3)}</text>
      </g>)}
      <path d={income + " L596 202 L24 202 Z"} fill="url(#stagingIncomeFill)"/>
      <path d={income} fill="none" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/>
      <path d={path("expenses")} fill="none" stroke="#28b9aa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
      {points("income").map((p, i) => <circle key={"i" + i} cx={p.x} cy={p.y} r={months.length < 12 ? 4 : 2.5} fill="#f97316"/>)}
      {points("expenses").map((p, i) => <circle key={"e" + i} cx={p.x} cy={p.y} r={months.length < 12 ? 3.5 : 2.5} fill="#28b9aa"/>)}
      {months.map((m, i) => <text key={m.month} x={24 + i * 572 / Math.max(1, months.length - 1)} y="225" textAnchor="middle" className="buta-x-label">{new Date(m.month + "-01T00:00:00Z").toLocaleDateString("en-US", { month: "short", timeZone: "UTC" })}</text>)}
    </svg>
  </div>;
}

export default function StagingOverview({
  data, onNavigate,
}: { data: V2StagingOverview; onNavigate: (id: ModuleId) => void }) {
  const [range, setRange] = useState<3 | 6 | 12>(6);
  const recent = data.months.at(-1);
  const cards = [
    { label: "Available balance", value: data.bankTotal, detail: "Current bank and cash balances", tint: "purple", mark: "↗" },
    { label: "Monthly income", value: recent?.income ?? 0, detail: "Active Salary records this month", tint: "teal", mark: "↗" },
    { label: "Monthly expenses", value: recent?.expenses ?? 0, detail: "Funds and Allowance spending this month", tint: "orange", mark: "↘" },
    { label: "Money lent", value: data.outstandingTotal, detail: `${data.activeLoans} active loan records`, tint: "pink", mark: "↗" },
  ] as const;
  return <>
    <section className="buta-metrics" aria-label="Staging financial summaries">
      {cards.map((m) => <div className={"buta-panel buta-metric buta-tint-" + m.tint} key={m.label}>
        <div className="buta-metric-top"><span>{m.label}</span><span className="buta-metric-mark">{m.mark}</span></div>
        <strong>{money.format(m.value)}</strong><small>{m.detail}</small>
      </div>)}
    </section>

    <div className="buta-main-grid">
      <section className="buta-panel buta-flow">
        <div className="buta-panel-heading">
          <div><h2>Cash flow</h2><p>Money coming in vs going out</p></div>
          <div className="buta-range" aria-label="Select chart period">
            {([3, 6, 12] as const).map((r) => <button key={r} aria-pressed={range === r}
              className={range === r ? "selected" : ""} onClick={() => setRange(r)}>{r}M</button>)}
          </div>
        </div>
        <div className="buta-legend"><span><i className="buta-legend-income"/>Income</span><span><i className="buta-legend-expense"/>Expenses</span></div>
        <CashFlowChart months={data.months.slice(-range)}/>
      </section>
      <section className="buta-panel buta-goals">
        <div className="buta-panel-heading"><div><h2>Savings goals</h2><p>Your progress at a glance</p></div><span className="buta-goal-count">{data.funds.length} active</span></div>
        {data.funds.length ? data.funds.map((fund, i) => {
          const progress = fund.goal > 0 ? Math.max(0, Math.min(100, fund.deposited / fund.goal * 100)) : 0;
          return <div className="buta-goal" key={fund.id}>
            <div className="buta-goal-head"><strong>{fund.name}</strong><span>{Math.round(progress)}%</span></div>
            <div className="buta-track"><span className={"buta-fill " + (["mint", "lilac", "peach"][i % 3])} style={{ width: progress + "%" }}/></div>
            <small>{money.format(fund.deposited)} deposited <span>/ {money.format(fund.goal)}</span></small>
          </div>;
        }) : <p className="buta-muted">No savings goals recorded.</p>}
        <button className="buta-text-link" onClick={() => onNavigate("funds")}>Explore funds →</button>
      </section>
    </div>

    <div className="buta-bottom-grid">
      <section className="buta-panel buta-activity">
        <div className="buta-panel-heading"><div><h2>Recent activity</h2><p>Latest account entries</p></div><span className="buta-pill">Staging records</span></div>
        <div className="buta-activity-list">{data.activity.length ? data.activity.map((t) => <div className="buta-activity-item" key={t.id}>
          <span className={"buta-activity-letter " + t.tone}>{t.letter}</span>
          <div className="buta-activity-label"><strong>{t.name}</strong><small>{t.detail}</small></div>
          <strong className={t.sign === "+" ? "buta-positive" : ""}>{t.sign}{money.format(t.amount)}</strong>
        </div>) : <p className="buta-muted">No recent income or expenses.</p>}</div>
      </section>
      <section className="buta-panel buta-shortcuts">
        <div className="buta-panel-heading"><div><h2>Explore modules</h2><p>Everything in one place</p></div></div>
        <div className="buta-shortcut-list">{([
          ["money-lent", "Money Lent"], ["salary", "Salary"], ["funds", "Funds"],
          ["electricity", "Electricity"], ["allowance", "Allowance"],
        ] as const).map(([id, label]) => <button key={id} onClick={() => onNavigate(id)}>
          <span className="buta-shortcut-icon" aria-hidden="true">{label.charAt(0)}</span>
          <span>{label}</span><span aria-hidden="true">→</span>
        </button>)}</div>
      </section>
    </div>
  </>;
}
