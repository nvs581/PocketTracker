import Link from "next/link";
import { verifySession } from "@/lib/dal";
import NewPropertyForm from "@/components/electricity/NewPropertyForm";

export default async function NewPropertyPage() {
  await verifySession();

  return (
    <div className="space-y-6">
      <Link
        href="/electricity"
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        ← Back to Electricity
      </Link>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm p-6">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">New property</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
          Set up a meter to track. This isn&apos;t limited to what you already have -- add as many properties as you
          need.
        </p>
        <NewPropertyForm />
      </div>
    </div>
  );
}
