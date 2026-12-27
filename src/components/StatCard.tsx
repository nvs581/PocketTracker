export type Accent = "indigo" | "emerald" | "amber" | "sky" | "violet" | "rose";

const BORDER: Record<Accent, string> = {
  indigo: "border-l-indigo-500",
  emerald: "border-l-emerald-500",
  amber: "border-l-amber-500",
  sky: "border-l-sky-500",
  violet: "border-l-violet-500",
  rose: "border-l-rose-500",
};

const DOT: Record<Accent, string> = {
  indigo: "bg-indigo-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  rose: "bg-rose-500",
};

export function StatCard({
  label,
  value,
  accent,
  sub,
}: {
  label: string;
  value: string;
  accent: Accent;
  sub?: React.ReactNode;
}) {
  return (
    <div
      className={`bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm p-5 border-l-4 ${BORDER[accent]}`}
    >
      <span className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
        {label}
      </span>
      <p className="text-2xl font-bold text-slate-900 dark:text-white break-words">{value}</p>
      {sub}
    </div>
  );
}

export function StatChip({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent: Accent;
}) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 min-w-0">
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[accent]}`} />
      <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{label}</span>
      <span className="ml-auto text-sm font-semibold text-slate-900 dark:text-white whitespace-nowrap">
        {value}
      </span>
    </div>
  );
}
