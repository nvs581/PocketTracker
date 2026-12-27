export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-screen w-full bg-[#09090b] text-zinc-100 selection:bg-emerald-500/30 relative overflow-hidden flex items-center justify-center p-4 sm:p-6">
      {/* Subtle ambient emerald glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_top,rgba(16,185,129,0.12),transparent_55%)]"
      />

      <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        {/* Left brand panel (desktop) */}
        <section
          className="hidden lg:flex lg:col-span-6 flex-col justify-between space-y-8 pr-4"
          aria-label="Project BuTA introduction"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 font-semibold text-base ring-1 ring-emerald-500/30">
              B
            </div>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">BuTA</p>
              <p className="text-xs text-zinc-500">Personal Finance Workspace</p>
            </div>
          </div>

          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-medium tracking-wider uppercase text-emerald-300 ring-1 ring-emerald-500/20">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              V3 Workspace
            </span>
            <h1 className="text-4xl font-semibold tracking-tight text-white leading-[1.15]">
              Stay clear on every peso.
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed max-w-md">
              Track liquid banks, savings funds, salary allocations, money lent, allowance, and electricity submeters in one calm workspace.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {["Funds & Cash", "Salary & Budget", "Money Lent", "Allowance", "Electricity"].map((item) => (
              <span
                key={item}
                className="rounded-xl bg-zinc-900/80 px-3 py-1.5 text-xs font-medium text-zinc-300 ring-1 ring-white/[0.08]"
              >
                {item}
              </span>
            ))}
          </div>
        </section>

        {/* Right sign-in card */}
        <section className="lg:col-span-6 w-full max-w-md mx-auto" aria-label="Sign in">
          {children}
        </section>
      </div>
    </main>
  );
}
