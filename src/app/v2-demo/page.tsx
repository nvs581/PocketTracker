"use client";

import { useEffect, useState } from "react";
import "./demo.css";
import BuTABrandMark from "@/components/BuTABrandMark";
import { logout } from "@/app/actions/auth";
import MoneyLentDemo from "./MoneyLentDemo";
import FundsDemo from "./FundsDemo";
import SalaryDemo from "./SalaryDemo";
import AllowanceDemo from "./AllowanceDemo";
import ElectricityDemo from "./ElectricityDemo";
import InfoTip from "./InfoTip";
import V2DialogProvider from "./V2DialogProvider";
import { ConnectionStatus } from "./V2UiStates";
import StagingOverview, { type V2StagingOverview } from "./StagingOverview";
import { initialLoans } from "./loan-demo-data";
import { initialBanks, type Bank } from "./funds-demo-links";
import type { Loan } from "./loan-demo-math";

type Section = "overview" | "money-lent" | "salary" | "funds" | "electricity" | "allowance";
type IconName = "overview" | "hand" | "wallet" | "piggy" | "bolt" | "card" | "sun" | "moon" | "bell" | "plus" | "arrow" | "calendar" | "close" | "check" | "menu" | "logout";

const menu: { id: Section; label: string; icon: IconName }[] = [
  { id: "overview", label: "Overview", icon: "overview" },
  { id: "money-lent", label: "Money Lent", icon: "hand" },
  { id: "salary", label: "Salary", icon: "wallet" },
  { id: "funds", label: "Funds", icon: "piggy" },
  { id: "electricity", label: "Electricity", icon: "bolt" },
  { id: "allowance", label: "Allowance", icon: "card" },
];

const iconPaths: Record<IconName, React.ReactNode> = {
  overview: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  hand: <><path d="M4 11l4-3 4 1 3-2 5 2-6 8H8l-4-3z" /><path d="M2 12v6h4" /></>,
  wallet: <><rect x="3" y="6" width="18" height="15" rx="3" /><path d="M6 6V4a2 2 0 012-2h10" /><path d="M15 13h6v5h-6a2.5 2.5 0 010-5z" /></>,
  piggy: <><path d="M19 8a7 7 0 00-12 1H4v6h3a7 7 0 002 2v3h3v-2h3v2h3v-4a7 7 0 001-8z" /><circle cx="16" cy="11" r=".8" /><path d="M7 6L5 3" /></>,
  bolt: <path d="M13 2L4 14h7l-1 8 10-13h-7l1-7z" />,
  card: <><rect x="2" y="5" width="20" height="15" rx="3" /><path d="M2 10h20" /><path d="M6 16h4" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4l1.4 1.4m0-14.2l-1.4 1.4M6.3 17.7l-1.4 1.4" /></>,
  moon: <path d="M20.2 15.5A8.5 8.5 0 018.5 3.8 8.5 8.5 0 1020.2 15.5z" />,
  bell: <><path d="M18 8a6 6 0 00-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  arrow: <path d="M5 12h14m-6-6l6 6-6 6" />,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4M17 3v4M3 10h18" /></>,
  close: <path d="M5 5l14 14M19 5L5 19" />,
  check: <path d="M5 12l5 5L20 7" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  logout: <><path d="M9 5H5a2 2 0 00-2 2v10a2 2 0 002 2h4" /><path d="M13 8l4 4-4 4M17 12H8" /></>,
};

function Icon({ name, size = 19 }: { name: IconName; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name]}</svg>;
}

const money = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP", maximumFractionDigits: 0 });
const months = ["Dec", "Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
const earned = [54, 58, 61, 59, 65, 66, 63, 69, 70, 68, 72, 74.5];
const spent = [27, 30, 28, 34, 32, 29, 37, 33, 35, 31, 36, 32.18];

function Chart({ range }: { range: 3 | 6 | 12 }) {
  const a = earned.slice(-range);
  const b = spent.slice(-range);
  const labels = months.slice(-range);
  const plot = (data: number[]) => data.map((n, i) => ({
    x: 24 + (i * 572) / (data.length - 1),
    y: 202 - (n / 90) * 172,
  }));
  const path = (data: number[]) => plot(data).map((p, i) => (i ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1)).join(" ");
  const income = path(a);
  const expenses = path(b);
  return (
    <div className="buta-chart">
      <svg viewBox="0 0 620 228" role="img" aria-label={"Sample monthly income and expenses for the last " + range + " months"}>
        <defs>
          <linearGradient id="incomeFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f97316" stopOpacity=".22" /><stop offset="100%" stopColor="#f97316" stopOpacity="0" /></linearGradient>
        </defs>
        {[30, 87, 145, 202].map((y, i) => <g key={y}><line x1="24" y1={y} x2="596" y2={y} stroke="currentColor" className="buta-gridline" strokeDasharray="4 5" /><text x="3" y={y + 4} className="buta-y-label">{[90, 60, 30, 0][i]}k</text></g>)}
        <path d={income + " L596 202 L24 202 Z"} fill="url(#incomeFill)" />
        <path d={income} fill="none" stroke="#f97316" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={expenses} fill="none" stroke="#28b9aa" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {plot(a).map((p, i) => <circle key={"a" + i} cx={p.x} cy={p.y} r={range < 12 ? "4" : "2.5"} fill="#f97316" />)}
        {plot(b).map((p, i) => <circle key={"b" + i} cx={p.x} cy={p.y} r={range < 12 ? "3.5" : "2.5"} fill="#28b9aa" />)}
        {labels.map((l, i) => <text key={i} x={24 + i * 572 / (labels.length - 1)} y="225" textAnchor="middle" className="buta-x-label">{l}</text>)}
      </svg>
    </div>
  );
}

const metrics = [
  { label: "Available balance", value: 128450, delta: "+8.2% this month", tint: "purple", mark: "↗" },
  { label: "Monthly income", value: 74500, delta: "+5.4% vs last month", tint: "teal", mark: "↗" },
  { label: "Monthly expenses", value: 32180, delta: "43% of monthly income", tint: "orange", mark: "↘" },
  { label: "Money lent", value: 45600, delta: "4 active loan records", tint: "pink", mark: "↗" },
];

const savings = [
  { name: "Emergency fund", value: 82000, target: 120000, color: "mint" },
  { name: "Travel fund", value: 22500, target: 50000, color: "lilac" },
  { name: "New laptop", value: 18500, target: 35000, color: "peach" },
];

const activity = [
  { name: "Monthly salary", detail: "Salary · Nov 1", amount: 74500, sign: "+", letter: "S", tone: "mint" },
  { name: "Groceries", detail: "Allowance · Oct 30", amount: 2480, sign: "−", letter: "G", tone: "peach" },
  { name: "Savings contribution", detail: "Funds · Oct 28", amount: 5000, sign: "−", letter: "F", tone: "lilac" },
  { name: "Loan repayment received", detail: "Money Lent · Oct 25", amount: 3500, sign: "+", letter: "L", tone: "mint" },
];

const customerTips: Record<Section, string> = {
  overview: "See a summary of your money, income, spending and savings progress in one place.",
  "money-lent": "Track the amounts people owe you or that you owe, record repayments, and move settled loans to Completed or Archive.",
  salary: "Add payroll or freelance income, split the money between savings and expenses, and review contribution, tax and budget tools.",
  funds: "Review expenses, bank balances and savings goals. Open a record to update it or review its history.",
  electricity: "Manage meter readings, bills and payments for each property or tenant.",
  allowance: "See your monthly spending budget from Salary allocations and track purchases against it.",
};
const moduleDescription: Record<Section, string> = {
  overview: "A clear view of your financial life",
  "money-lent": "Track repayments and outstanding balances",
  salary: "Understand your income and allocations",
  funds: "Watch your savings grow",
  electricity: "Keep utility billing organized",
  allowance: "Stay in control of everyday spending",
};

export default function BuTAV2Demo({ staging = false, production = false, overview }: { staging?: boolean; production?: boolean; overview?: V2StagingOverview }) {
  const [section, setSection] = useState<Section>("overview");
  const [range, setRange] = useState<3 | 6 | 12>(6);
  const [dark, setDark] = useState(true);
  const [showMore, setShowMore] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [newLoanSignal, setNewLoanSignal] = useState(0);
  const [newExpenseSignal, setNewExpenseSignal] = useState(0);
  const [newSalarySignal, setNewSalarySignal] = useState(0);
  const [newElectricitySignal, setNewElectricitySignal] = useState(0);
  const [loans, setLoans] = useState<Loan[]>(staging ? [] : initialLoans);
  const [banks, setBanks] = useState<Bank[]>(staging ? [] : initialBanks);
  const [notice, setNotice] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const targetModule = new URLSearchParams(window.location.search).get("module");
      if (menu.some((item) => item.id === targetModule)) setSection(targetModule as Section);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);
  const navigate = (id: Section) => {
    setSection(id);
    setShowMore(false);
    if (staging) {
      const url = new URL(window.location.href);
      if (id === "overview") url.searchParams.delete("module");
      else url.searchParams.set("module", id);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const activeName = menu.find((m) => m.id === section)?.label ?? "Overview";

  return (
    <div className="buta-v2" data-mode={dark ? "dark" : "light"}>
      <V2DialogProvider>
      <div className="buta-shell">
        <aside className="buta-sidebar" aria-label="Main navigation">
          <div className="buta-brand">
            <span className="buta-logo"><BuTABrandMark size={42} /></span>
            <span><strong>BuTA</strong><small>FINANCE STUDIO</small></span>
          </div>
          <div className="buta-nav-title">WORKSPACE</div>
          <nav className="buta-side-nav" aria-label="BuTA modules">
            {menu.map((item) => (
              <button key={item.id} onClick={() => navigate(item.id)} className={"buta-nav-btn" + (section === item.id ? " is-active" : "")} aria-current={section === item.id ? "page" : undefined}><Icon name={item.icon}/><span>{item.label}</span>{section === item.id && <span className="buta-nav-dot" />}</button>
            ))}
          </nav>
          <div className="buta-side-bottom"><span className="buta-demo-icon"><Icon name="check" size={16}/></span><div><strong>{staging ? (production ? "My personal workspace" : "Staging environment") : "Safe preview mode"}</strong><small>{staging ? (production ? "Authenticated · live data" : "Authenticated · test database") : "Mock figures only · No database"}</small></div></div>
        </aside>

        <main className="buta-main">
          <header className="buta-topbar">
            <div className="buta-breadcrumb"><span className="buta-mobile-brand"><BuTABrandMark size={28}/></span><span>Workspace</span><span className="buta-breadcrumb-divider">/</span><strong>{activeName}</strong></div>
            <div className="buta-actions">
              <span className="buta-date"><Icon name="calendar" size={15}/> {staging ? new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "November 2026"}</span>
              <button className="buta-icon-btn" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title="Toggle theme" onClick={() => setDark(!dark)}><Icon name={dark ? "sun" : "moon"} size={19}/></button>
              <button className="buta-icon-btn" aria-label="Notifications" onClick={() => setNotice(!notice)}><Icon name="bell" size={19}/><i className="buta-unread" /></button>
              {staging && <form action={logout} className="buta-logout-form">
                <button type="submit" className="buta-logout-btn" title="Log out" aria-label="Log out">
                  <Icon name="logout" size={17}/><span>Log out</span>
                </button>
              </form>}
              <span className="buta-avatar" aria-label={staging ? "Signed-in account" : "Demo profile"}>B</span>
            </div>
            {notice && <div role="status" className="buta-notice">{staging ? (production ? "Notifications are not enabled." : "Notifications are not connected in staging.") : "This preview has no live notifications."}</div>}
          </header>

          <div className="buta-content">
            <ConnectionStatus />
            <div className="buta-heading-row">
              <div><div className="buta-eyebrow"><span className="buta-live-dot" /> {staging ? (production ? "BUTA V2 · LIVE" : "BUTA V2 · STAGING") : "BUTA V2 · DESIGN PREVIEW"} <span className="buta-demo-tag">{staging ? (production ? "LIVE" : "TEST DATABASE") : "DEMO DATA"}</span></div><h1>{section === "overview" ? "Financial overview" : activeName} <InfoTip text={customerTips[section]} label={"About " + activeName}/></h1><p>{moduleDescription[section]}. <span className="buta-muted">{staging ? (production ? "Connected to your live financial database." : "Connected to your separate Turso testing database. Production is unchanged.") : "All values are fictional."}</span></p></div>
              {(!staging || (section !== "overview" && section !== "allowance")) && <button className="buta-primary-btn" onClick={() => section === "money-lent" ? setNewLoanSignal(n => n + 1) : section === "funds" ? (setNewExpenseSignal(n => n + 1), undefined) : section === "salary" ? setNewSalarySignal(n => n + 1) : section === "electricity" ? setNewElectricitySignal(n => n + 1) : setDialog(true)}><Icon name="plus" size={18}/><span>{section === "money-lent" ? "New loan" : section === "funds" ? "New expense" : section === "salary" ? "Add record" : section === "electricity" ? "New property" : "Quick add"}</span></button>}
            </div>

            {section === "overview" ? (
              staging ? (overview ? <StagingOverview data={overview} onNavigate={navigate} /> : <section className="buta-panel"><h2>{production ? "Financial data unavailable" : "Staging data unavailable"}</h2><p>Reload this page to retry.</p></section>) : <>
                <section className="buta-metrics" aria-label="Sample financial summaries">
                  {metrics.map((m) => <div className={"buta-panel buta-metric buta-tint-" + m.tint} key={m.label}><div className="buta-metric-top"><span>{m.label}</span><span className="buta-metric-mark">{m.mark}</span></div><strong>{money.format(m.value)}</strong><small>{m.delta}</small></div>)}
                </section>

                <div className="buta-main-grid">
                  <section className="buta-panel buta-flow">
                    <div className="buta-panel-heading"><div><h2>Cash flow</h2><p>Money coming in vs going out</p></div><div className="buta-range" aria-label="Select chart period">{([3, 6, 12] as const).map((r) => <button key={r} aria-pressed={range === r} className={range === r ? "selected" : ""} onClick={() => setRange(r)}>{r}M</button>)}</div></div>
                    <div className="buta-legend"><span><i className="buta-legend-income"/>Income</span><span><i className="buta-legend-expense"/>Expenses</span></div>
                    <Chart range={range} />
                  </section>
                  <section className="buta-panel buta-goals">
                    <div className="buta-panel-heading"><div><h2>Savings goals</h2><p>Your progress at a glance</p></div><span className="buta-goal-count">3 active</span></div>
                    {savings.map((s) => { const progress = Math.round(s.value / s.target * 100); return <div className="buta-goal" key={s.name}><div className="buta-goal-head"><strong>{s.name}</strong><span>{progress}%</span></div><div className="buta-track"><span className={"buta-fill " + s.color} style={{ width: progress + "%" }} /></div><small>{money.format(s.value)} <span>/ {money.format(s.target)}</span></small></div>; })}
                    <button className="buta-text-link" onClick={() => navigate("funds")}>Explore funds <Icon name="arrow" size={15}/></button>
                  </section>
                </div>

                <div className="buta-bottom-grid">
                  <section className="buta-panel buta-activity">
                    <div className="buta-panel-heading"><div><h2>Recent activity</h2><p>Latest sample entries</p></div><span className="buta-pill">October – November</span></div>
                    <div className="buta-activity-list">{activity.map((t) => <div className="buta-activity-item" key={t.name}><span className={"buta-activity-letter " + t.tone}>{t.letter}</span><div className="buta-activity-label"><strong>{t.name}</strong><small>{t.detail}</small></div><strong className={t.sign === "+" ? "buta-positive" : ""}>{t.sign}{money.format(t.amount)}</strong></div>)}</div>
                  </section>
                  <section className="buta-panel buta-shortcuts"><div className="buta-panel-heading"><div><h2>Explore modules</h2><p>Everything in one place</p></div></div><div className="buta-shortcut-list">{menu.filter((m) => m.id !== "overview").map((m) => <button key={m.id} onClick={() => navigate(m.id)}><span className="buta-shortcut-icon"><Icon name={m.icon} size={18}/></span><span>{m.label}</span><Icon name="arrow" size={16}/></button>)}</div></section>
                </div>
              </>
            ) : section === "money-lent" ? (
              <MoneyLentDemo addSignal={newLoanSignal} loans={loans} setLoans={setLoans} staging={staging} />
            ) : section === "salary" ? (
              <SalaryDemo addSignal={newSalarySignal} loans={loans} staging={staging} />
            ) : section === "funds" ? (
              <FundsDemo addSignal={newExpenseSignal} loans={loans} setLoans={setLoans} banks={banks} setBanks={setBanks} staging={staging} />
            ) : section === "allowance" ? (
              <AllowanceDemo staging={staging} />
            ) : section === "electricity" ? (
              <ElectricityDemo addSignal={newElectricitySignal} staging={staging} />
            ) : (
              <section className="buta-module-demo">
                <div className="buta-panel buta-module-hero"><span className="buta-module-icon"><Icon name={menu.find((m) => m.id === section)!.icon} size={34}/></span><h2>{activeName} workspace</h2><p>Here is how the {activeName.toLowerCase()} module will look inside the redesigned interface. Interactive financial data entry is intentionally disabled in this design demo.</p><span className="buta-coming-soon">Module redesign · Next phase</span></div>
                <div className="buta-panel buta-module-side"><h3>Consistent on every screen</h3><p>The same layout system works on desktop, tablet, and phone. Use the sidebar or bottom tabs to switch modules.</p><button className="buta-text-link" onClick={() => navigate("overview")}>Back to overview <Icon name="arrow" size={16}/></button></div>
              </section>
            )}
            <p className="buta-footer-note">{staging ? (production ? "Project BuTA V2 · Personal finance tracking app" : "Project BuTA V2 · Isolated staging database · Real account records · Production unchanged") : "Project BuTA V2 • UI prototype • No connection to live Turso data"}</p>
          </div>
        </main>
      </div>

      <nav className="buta-mobile-nav" aria-label="Mobile navigation">
        {menu.filter((m) => ["overview", "money-lent", "funds", "allowance"].includes(m.id)).map((m) => <button key={m.id} onClick={() => navigate(m.id)} className={section === m.id ? "selected" : ""} aria-current={section === m.id ? "page" : undefined}><Icon name={m.icon} size={20}/><span>{m.label === "Money Lent" ? "Lending" : m.label}</span></button>)}
        <button onClick={() => setShowMore(!showMore)} className={showMore || section === "salary" || section === "electricity" ? "selected" : ""} aria-expanded={showMore}><Icon name="menu" size={20}/><span>More</span></button>
      </nav>
      {showMore && <div className="buta-more-overlay" onClick={() => setShowMore(false)}><div className="buta-more-panel" onClick={(e) => e.stopPropagation()}><div className="buta-more-title"><strong>All modules</strong><button aria-label="Close menu" onClick={() => setShowMore(false)}><Icon name="close"/></button></div>{menu.map((m) => <button key={m.id} onClick={() => navigate(m.id)}><Icon name={m.icon}/>{m.label}</button>)}
          {staging && <form action={logout} className="buta-more-logout">
            <button type="submit"><Icon name="logout"/>Log out</button>
          </form>}
        </div></div>}
      {dialog && !staging && <div className="buta-modal-backdrop" onClick={() => setDialog(false)}><div role="dialog" aria-modal="true" aria-labelledby="buta-modal-title" className="buta-modal" onClick={(e) => e.stopPropagation()}><button className="buta-modal-close" aria-label="Close" onClick={() => setDialog(false)}><Icon name="close"/></button><span className="buta-module-icon"><Icon name="plus" size={26}/></span><h2 id="buta-modal-title">Quick add</h2><p>This is a visual-only demo. Recording real expenses, payments, or savings will be added once we connect a separate development database.</p><button className="buta-primary-btn" onClick={() => setDialog(false)}>Got it</button></div></div>}
      </V2DialogProvider>
    </div>
  );
}
