import Link from "next/link";

export type ToolAccent = "indigo" | "emerald" | "amber" | "violet" | "sky" | "rose";

const ACCENT_TILE: Record<ToolAccent, string> = {
  indigo: "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-300",
  emerald: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300",
  amber: "bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300",
  violet: "bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-300",
  sky: "bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300",
  rose: "bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-300",
};

function CardContent({
  label,
  description,
  accent,
  icon,
  comingSoon,
}: {
  label: string;
  description: string;
  accent: ToolAccent;
  icon: React.ReactNode;
  comingSoon: boolean;
}) {
  return (
    <>
      <div className="flex items-start justify-between">
        <div className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${ACCENT_TILE[accent]}`}>
          {icon}
        </div>
        {comingSoon && (
          <span className="rounded-full bg-slate-100 dark:bg-slate-700 px-2.5 py-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            Coming Soon
          </span>
        )}
      </div>
      <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">{label}</h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
    </>
  );
}

export default function ToolCard({
  label,
  description,
  accent,
  icon,
  href,
}: {
  label: string;
  description: string;
  accent: ToolAccent;
  icon: React.ReactNode;
  href?: string;
}) {
  if (!href) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 opacity-60 cursor-default">
        <CardContent label={label} description={description} accent={accent} icon={icon} comingSoon />
      </div>
    );
  }

  return (
    <Link
      href={href}
      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 transition-all"
    >
      <CardContent label={label} description={description} accent={accent} icon={icon} comingSoon={false} />
    </Link>
  );
}
