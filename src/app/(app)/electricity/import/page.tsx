import Link from "next/link";
import { verifySession } from "@/lib/dal";
import ImportBackupForm from "@/components/electricity/ImportBackupForm";

export default async function ImportPage() {
  await verifySession();

  return (
    <div className="space-y-6">
      <Link
        href="/electricity"
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        ← All properties
      </Link>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm p-6">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Import</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
          Restore properties, tenants, and billing history from a file downloaded via the Export button on the
          Properties page -- useful for moving your data from one environment to another (e.g. local to your
          deployed app). Properties in the file that already exist here by name are skipped with an error, not
          overwritten.
        </p>
        <ImportBackupForm />
      </div>
    </div>
  );
}
