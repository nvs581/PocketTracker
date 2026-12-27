"use client";

import { useEffect, useMemo, useState } from "react";
import "./v3-theme.css";
import { logout } from "@/app/actions/auth";
import { authClient } from "@/lib/auth-client";
import {
  STORAGE_KEYS,
  buildSampleGuestData,
  clearPocketTrackerLocalStorage,
  readLocalJson,
  writeLocalJson,
} from "@/lib/local-store";
import V2DialogProvider from "@/app/v2-demo/V2DialogProvider";
import { ConnectionStatus } from "@/app/v2-demo/V2UiStates";
import MoneyLentDemo from "@/app/v2-demo/MoneyLentDemo";
import FundsDemo from "@/app/v2-demo/FundsDemo";
import SalaryDemo from "@/app/v2-demo/SalaryDemo";
import AllowanceDemo from "@/app/v2-demo/AllowanceDemo";
import ElectricityDemo from "@/app/v2-demo/ElectricityDemo";
import type { Bank } from "@/app/v2-demo/funds-demo-links";
import type { Loan } from "@/app/v2-demo/loan-demo-math";
import type { V3Data, V3Tab } from "./types";

function php(value: number) {
  return new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 0,
  }).format(value);
}

const NAV_ITEMS: { id: V3Tab; label: string; short: string; icon: string }[] = [
  { id: "overview", label: "Overview", short: "Home", icon: "◉" },
  { id: "funds", label: "Funds & Cash", short: "Funds", icon: "◈" },
  { id: "salary", label: "Salary & Budget", short: "Salary", icon: "◎" },
  { id: "lent", label: "Money Lent", short: "Lent", icon: "↗" },
  { id: "allowance", label: "Allowance", short: "Allow", icon: "◇" },
  { id: "electricity", label: "Electricity", short: "Power", icon: "⚡" },
];

export default function V3App({ data: serverData }: { data: V3Data }) {
  const isCloud = serverData.mode === "cloud";
  const [tab, setTab] = useState<V3Tab>("overview");
  const [chartRange, setChartRange] = useState<6 | 12>(12);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [banks, setBanks] = useState<Bank[]>([]);
  const [sampleLoaded, setSampleLoaded] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [newLoanSignal, setNewLoanSignal] = useState(0);
  const [newExpenseSignal, setNewExpenseSignal] = useState(0);
  const [newSalarySignal, setNewSalarySignal] = useState(0);
  const [newElectricitySignal, setNewElectricitySignal] = useState(0);

  // Hydrate browser-cached state in Local Mode
  useEffect(() => {
    if (isCloud) {
      setHydrated(true);
      return;
    }
    setLoans(readLocalJson<Loan[]>(STORAGE_KEYS.loans, []));
    setBanks(readLocalJson<Bank[]>(STORAGE_KEYS.banks, []));
    setSampleLoaded(readLocalJson<boolean>(STORAGE_KEYS.sampleLoaded, false));
    setHydrated(true);
  }, [isCloud]);

  // Persist browser-cached state whenever local banks/loans change
  useEffect(() => {
    if (isCloud || !hydrated) return;
    writeLocalJson(STORAGE_KEYS.loans, loans);
  }, [isCloud, hydrated, loans]);

  useEffect(() => {
    if (isCloud || !hydrated) return;
    writeLocalJson(STORAGE_KEYS.banks, banks);
  }, [isCloud, hydrated, banks]);

  const data: V3Data = useMemo(() => {
    if (isCloud) return serverData;
    const base = sampleLoaded
      ? buildSampleGuestData(serverData.googleAuthEnabled).data
      : serverData;
    const liveBankTotal = banks.reduce((s, b) => s + b.amount, 0);
    const activeLoans = loans.filter((l) => l.status === "active");
    const liveLent = activeLoans.reduce((s, l) => s + l.principal, 0);
    return {
      ...base,
      totals: {
        ...base.totals,
        bankTotal: liveBankTotal,
        bankCount: banks.length,
        outstandingLent: liveLent,
        activeLoansCount: activeLoans.length,
      },
    };
  }, [isCloud, serverData, sampleLoaded, banks, loans]);

  const hasLocalData = !isCloud && (sampleLoaded || banks.length > 0 || loans.length > 0);

  function handleLoadSampleData() {
    const sample = buildSampleGuestData(serverData.googleAuthEnabled);
    setLoans(sample.loans);
    setBanks(sample.banks);
    setSampleLoaded(true);
    writeLocalJson(STORAGE_KEYS.loans, sample.loans);
    writeLocalJson(STORAGE_KEYS.banks, sample.banks);
    writeLocalJson(STORAGE_KEYS.sampleLoaded, true);
  }

  function handleClearLocalData() {
    clearPocketTrackerLocalStorage();
    setLoans([]);
    setBanks([]);
    setSampleLoaded(false);
  }

  async function handleGoogleSignIn() {
    setSigningIn(true);
    try {
      await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
      });
    } finally {
      setSigningIn(false);
    }
  }

  const netPosition = data.totals.bankTotal + data.totals.fundsTotal + data.totals.outstandingLent;
  const visibleMonths = data.months.slice(-chartRange);
  const maxFlow = Math.max(
    1,
    ...visibleMonths.flatMap((m) => [m.income, m.expenses])
  );

  function switchTab(next: V3Tab) {
    setNewLoanSignal(0);
    setNewExpenseSignal(0);
    setNewSalarySignal(0);
    setNewElectricitySignal(0);
    setTab(next);
  }

  return (
    <V2DialogProvider>
      <div className="v3-root buta-v2 is-dark min-h-screen w-full overflow-x-clip bg-[#09090b] text-zinc-100 selection:bg-emerald-500/30">
        <div className="flex min-h-screen w-full">
          {/* Desktop Slim Sidebar */}
          <aside className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between border-r border-white/[0.06] bg-[#0b0b0e] px-4 py-6 sticky top-0 h-screen">
            <div className="space-y-8">
              <div className="flex items-center justify-between px-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 font-semibold text-sm ring-1 ring-emerald-500/30">
                    P
                  </div>
                  <div>
                    <p className="text-sm font-semibold tracking-tight text-white">PocketTracker</p>
                    <p className="text-[11px] text-zinc-500">
                      {isCloud ? "Cloud Synced" : "Local Browser Mode"}
                    </p>
                  </div>
                </div>
              </div>

              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => switchTab(item.id)}
                      className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
                        active
                          ? "bg-white/[0.08] text-white shadow-sm ring-1 ring-white/[0.08]"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                      }`}
                    >
                      <span className={`text-base ${active ? "text-emerald-400" : "text-zinc-500"}`}>
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-white/[0.06] pt-4 px-2 space-y-2">
              <p className="truncate text-xs text-zinc-500">{data.userEmail}</p>
              {isCloud ? (
                <form action={logout}>
                  <button
                    type="submit"
                    className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
                  >
                    Sign out
                  </button>
                </form>
              ) : (
                <div className="space-y-1.5">
                  {data.googleAuthEnabled && (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={handleGoogleSignIn}
                      className="w-full rounded-lg bg-white/[0.08] px-2.5 py-1.5 text-left text-xs font-medium text-white hover:bg-white/[0.12] transition-colors disabled:opacity-50"
                    >
                      {signingIn ? "Connecting..." : "Sign in with Google"}
                    </button>
                  )}
                  {!hasLocalData ? (
                    <button
                      type="button"
                      onClick={handleLoadSampleData}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-emerald-400 hover:bg-emerald-500/10 transition-colors"
                    >
                      Load sample data
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleClearLocalData}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200 transition-colors"
                    >
                      Clear local data
                    </button>
                  )}
                </div>
              )}
            </div>
          </aside>

          {/* Main Content Area — full-width fluid desktop layout */}
          <main className="flex-1 min-w-0 px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:py-7">
            <div className="w-full">
              <ConnectionStatus />

              {/* Top Header */}
              <header className="flex items-center justify-between gap-3 mb-5 lg:mb-7">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400 font-semibold text-sm ring-1 ring-emerald-500/30">
                    P
                  </div>
                  <div className="min-w-0">
                    <h1 className="truncate text-lg sm:text-xl lg:text-2xl font-semibold tracking-tight text-white">
                      {NAV_ITEMS.find((i) => i.id === tab)?.label}
                    </h1>
                    <p className="hidden sm:block text-xs text-zinc-500 mt-0.5">
                      {isCloud
                        ? "Synced live to cloud"
                        : "Saved locally in your browser · No login required"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isCloud && !hasLocalData && (
                    <button
                      type="button"
                      onClick={handleLoadSampleData}
                      className="whitespace-nowrap shrink-0 rounded-xl bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30 hover:bg-emerald-500/25 transition-colors"
                    >
                      Load sample data
                    </button>
                  )}
                  {isCloud ? (
                    <form action={logout} className="lg:hidden">
                      <button
                        type="submit"
                        className="whitespace-nowrap shrink-0 rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-medium text-zinc-300 ring-1 ring-white/[0.08] hover:bg-white/[0.1] transition-colors"
                      >
                        Sign out
                      </button>
                    </form>
                  ) : data.googleAuthEnabled ? (
                    <button
                      type="button"
                      disabled={signingIn}
                      onClick={handleGoogleSignIn}
                      className="lg:hidden whitespace-nowrap shrink-0 rounded-xl bg-white/[0.08] px-3 py-2 text-xs font-medium text-white ring-1 ring-white/[0.1] hover:bg-white/[0.14] transition-colors disabled:opacity-50"
                    >
                      {signingIn ? "..." : "Google Sign In"}
                    </button>
                  ) : null}
                </div>
              </header>

              {/* OVERVIEW TAB — Rich 12-Column Desktop Bento Grid */}
              {tab === "overview" && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
                  {/* Hero Position Card (8 cols on desktop) */}
                  <section className="lg:col-span-8 rounded-3xl bg-gradient-to-br from-zinc-900/95 via-zinc-900/70 to-emerald-950/20 p-6 lg:p-7 ring-1 ring-white/[0.08] flex flex-col justify-between">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                          Total Tracked Position
                        </p>
                        <p className="mt-2 text-4xl lg:text-5xl font-semibold tracking-tight text-white tabular-nums">
                          {php(netPosition)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setTab("funds");
                            setNewExpenseSignal((n) => n + 1);
                          }}
                          className="rounded-xl bg-white/[0.07] hover:bg-white/[0.12] px-3 py-2 text-xs font-medium text-zinc-200 ring-1 ring-white/[0.08] transition-colors"
                        >
                          + Expense
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTab("salary");
                            setNewSalarySignal((n) => n + 1);
                          }}
                          className="rounded-xl bg-white/[0.07] hover:bg-white/[0.12] px-3 py-2 text-xs font-medium text-zinc-200 ring-1 ring-white/[0.08] transition-colors"
                        >
                          + Salary
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTab("lent");
                            setNewLoanSignal((n) => n + 1);
                          }}
                          className="rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30 transition-colors"
                        >
                          + Loan
                        </button>
                      </div>
                    </div>

                    <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3 border-t border-white/[0.06] pt-5">
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-500 truncate">Liquid Banks</p>
                        <p className="mt-1 text-sm sm:text-base lg:text-lg font-semibold text-zinc-100 tabular-nums truncate">
                          {php(data.totals.bankTotal)}
                        </p>
                        <p className="text-[11px] text-zinc-500">{data.totals.bankCount} accounts</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-500 truncate">Savings Funds</p>
                        <p className="mt-1 text-sm sm:text-base lg:text-lg font-semibold text-emerald-400 tabular-nums truncate">
                          {php(data.totals.fundsTotal)}
                        </p>
                        <p className="text-[11px] text-zinc-500">{data.funds.length} funds</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-500 truncate">Money Lent</p>
                        <p className="mt-1 text-sm sm:text-base lg:text-lg font-semibold text-indigo-300 tabular-nums truncate">
                          {php(data.totals.outstandingLent)}
                        </p>
                        <p className="text-[11px] text-zinc-500">{data.totals.activeLoansCount} active</p>
                      </div>
                    </div>
                  </section>

                  {/* Right KPI Stack (4 cols on desktop) */}
                  <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-4">
                    <button
                      type="button"
                      onClick={() => setTab("salary")}
                      className="text-left rounded-2xl bg-zinc-900/65 p-5 ring-1 ring-white/[0.07] hover:bg-zinc-900 hover:ring-white/[0.14] transition-all flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-zinc-400">This Month&apos;s Cashflow</p>
                        <span className="text-xs text-emerald-400">Salary →</span>
                      </div>
                      <p className="mt-2 text-2xl font-semibold text-emerald-400 tabular-nums">
                        {php(data.totals.monthlySalary)}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                        {php(data.totals.monthlyExpenses)} spent this month
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab("electricity")}
                      className="text-left rounded-2xl bg-zinc-900/65 p-5 ring-1 ring-white/[0.07] hover:bg-zinc-900 hover:ring-white/[0.14] transition-all flex flex-col justify-between"
                    >
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-zinc-400">Electricity & Utilities</p>
                        <span className="text-xs text-zinc-400">Power →</span>
                      </div>
                      <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                        {data.totals.activePropertiesCount} Properties
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        Submeters, readings & tenant splits
                      </p>
                    </button>
                  </div>

                  {/* 12-Month Cashflow Chart (7 cols on desktop) */}
                  <section className="lg:col-span-7 min-w-0 overflow-hidden rounded-2xl bg-zinc-900/60 p-4 sm:p-5 lg:p-6 ring-1 ring-white/[0.07]">
                    <div className="flex items-center justify-between mb-5">
                      <div>
                        <h2 className="text-sm font-semibold text-white">Cashflow Trend</h2>
                        <p className="text-xs text-zinc-500">Income vs. expenses</p>
                      </div>
                      <div className="inline-flex rounded-lg bg-zinc-950/80 p-0.5 ring-1 ring-white/[0.06]">
                        {([6, 12] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setChartRange(r)}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                              chartRange === r ? "bg-white/[0.1] text-white" : "text-zinc-500 hover:text-zinc-300"
                            }`}
                          >
                            {r}M
                          </button>
                        ))}
                      </div>
                    </div>

                    <div
                      className={`grid ${
                        chartRange === 12 ? "grid-cols-12" : "grid-cols-6"
                      } gap-1 sm:gap-2 h-44 pt-2 w-full`}
                    >
                      {visibleMonths.map((m) => {
                        const incH = Math.max(4, Math.round((m.income / maxFlow) * 100));
                        const expH = Math.max(4, Math.round((m.expenses / maxFlow) * 100));
                        return (
                          <div key={m.month} className="min-w-0 flex flex-col items-center gap-2 h-full">
                            <div className="flex-1 w-full flex items-end justify-center gap-0.5 sm:gap-1 px-0.5">
                              <div
                                title={`Income: ${php(m.income)}`}
                                className="flex-1 max-w-[10px] rounded-t-md bg-emerald-400/85 transition-all"
                                style={{ height: `${incH}%` }}
                              />
                              <div
                                title={`Expenses: ${php(m.expenses)}`}
                                className="flex-1 max-w-[10px] rounded-t-md bg-zinc-600/80 transition-all"
                                style={{ height: `${expH}%` }}
                              />
                            </div>
                            <span className="text-[9px] sm:text-[10px] text-zinc-500 truncate max-w-full">
                              {m.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    <div className="mt-4 flex items-center gap-4 text-[11px] text-zinc-400">
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-400" /> Income
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-zinc-500" /> Expenses
                      </span>
                    </div>
                  </section>

                  {/* Savings Funds Progress (5 cols on desktop) */}
                  <section className="lg:col-span-5 rounded-2xl bg-zinc-900/60 p-5 lg:p-6 ring-1 ring-white/[0.07] flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-sm font-semibold text-white">Savings Funds</h2>
                        <button
                          type="button"
                          onClick={() => setTab("funds")}
                          className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                        >
                          Manage →
                        </button>
                      </div>
                      <div className="space-y-3.5">
                        {data.funds.slice(0, 5).map((f) => {
                          const pct = f.goal > 0 ? Math.min(100, Math.round((f.held / f.goal) * 100)) : 0;
                          return (
                            <div key={f.id} className="space-y-1.5">
                              <div className="flex items-baseline justify-between text-xs">
                                <span className="font-medium text-zinc-200 truncate pr-2">{f.name}</span>
                                <span className="text-zinc-400 tabular-nums shrink-0">
                                  {php(f.held)} <span className="text-zinc-600">/ {php(f.goal)}</span>
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                                <div
                                  className="h-full rounded-full bg-emerald-400"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </section>

                  {/* Recent Activity Feed (12 cols on desktop, 2-col inner grid on lg) */}
                  <section className="lg:col-span-12 rounded-2xl bg-zinc-900/60 p-5 lg:p-6 ring-1 ring-white/[0.07]">
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-sm font-semibold text-white">Recent Activity</h2>
                      <span className="text-xs text-zinc-500">Latest {data.activity.length} entries</span>
                    </div>
                    {data.activity.length === 0 ? (
                      <p className="text-sm text-zinc-500 py-4 text-center">No recent activity yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y md:divide-y-0 divide-white/[0.05]">
                        {data.activity.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between py-3 md:border-b md:border-white/[0.05]"
                          >
                            <div className="min-w-0 pr-4">
                              <p className="truncate text-sm font-medium text-zinc-100">{item.title}</p>
                              <p className="text-xs text-zinc-500">{item.subtitle}</p>
                            </div>
                            <p
                              className={`shrink-0 text-sm font-medium tabular-nums ${
                                item.sign === "+" ? "text-emerald-400" : "text-zinc-200"
                              }`}
                            >
                              {item.sign}
                              {php(item.amount)}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* FULL INTERACTIVE MODULES (Local browser mode by default; Cloud synced when signed in) */}
              {tab !== "overview" && (
                <div className="v3-module-stage">
                  {tab === "funds" && (
                    <FundsDemo
                      addSignal={newExpenseSignal}
                      loans={loans}
                      setLoans={setLoans}
                      banks={banks}
                      setBanks={setBanks}
                      staging={isCloud}
                    />
                  )}
                  {tab === "salary" && (
                    <SalaryDemo
                      addSignal={newSalarySignal}
                      loans={loans}
                      staging={isCloud}
                    />
                  )}
                  {tab === "lent" && (
                    <MoneyLentDemo
                      addSignal={newLoanSignal}
                      loans={loans}
                      setLoans={setLoans}
                      staging={isCloud}
                    />
                  )}
                  {tab === "allowance" && <AllowanceDemo staging={isCloud} />}
                  {tab === "electricity" && (
                    <ElectricityDemo addSignal={newElectricitySignal} staging={isCloud} />
                  )}
                </div>
              )}
            </div>
          </main>
        </div>

        {/* Mobile/Tablet Fixed Bottom Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-50 border-t border-white/[0.08] bg-[#09090b]/92 backdrop-blur-xl px-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-2">
          <div className="grid grid-cols-6 gap-0.5">
            {NAV_ITEMS.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex flex-col items-center justify-center rounded-xl py-1.5 transition-colors ${
                    active ? "text-emerald-400" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  <span className="text-base leading-none">{item.icon}</span>
                  <span className="mt-1 text-[10px] font-medium">{item.short}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </V2DialogProvider>
  );
}
