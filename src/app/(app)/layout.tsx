import Link from "next/link";
import BuTABrandMark from "@/components/BuTABrandMark";
import ThemeToggle from "@/components/ThemeToggle";
import SubmitButton from "@/components/SubmitButton";
import MobileNav from "@/components/MobileNav";
import { verifySession } from "@/lib/dal";
import { logout } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await verifySession();

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <BuTABrandMark size={32} />
              <span>Project BuTA</span>
            </Link>
            <nav className="hidden lg:flex items-center gap-1">
              <Link
                href="/money-lent"
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                Money Lent
              </Link>
              <Link
                href="/salary"
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                Salary
              </Link>
              <Link
                href="/funds"
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                Funds
              </Link>
              <Link
                href="/electricity"
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                Electricity
              </Link>
              <Link
                href="/allowance"
                className="px-3 py-1.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors"
              >
                Allowance
              </Link>
            </nav>
          </div>
          <div className="hidden lg:flex items-center gap-3">
            <form action={logout}>
              <SubmitButton
                pendingText="Logging out…"
                className="text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors"
              >
                Logout
              </SubmitButton>
            </form>
            <ThemeToggle />
          </div>
          <MobileNav logout={logout} />
        </div>
      </header>
      <main className="flex-1 max-w-6xl mx-auto w-full px-4 sm:px-6 py-8">{children}</main>
    </>
  );
}
