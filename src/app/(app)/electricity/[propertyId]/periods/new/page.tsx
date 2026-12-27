import Link from "next/link";
import { notFound } from "next/navigation";
import { getTenantsForPeriodEntry } from "@/lib/queries";
import { verifySession } from "@/lib/dal";
import NewPeriodForm from "@/components/electricity/NewPeriodForm";

export default async function NewPeriodPage({
  params,
}: {
  params: Promise<{ propertyId: string }>;
}) {
  const { propertyId } = await params;
  const id = Number(propertyId);
  const { userId } = await verifySession();
  const data = await getTenantsForPeriodEntry(id, userId);
  if (!data) notFound();

  return (
    <div className="space-y-6">
      <Link
        href={`/electricity/${id}`}
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        ← Back to Property
      </Link>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-sm p-6">
        <h1 className="text-lg font-semibold text-slate-900 dark:text-white mb-5">Add Billing Period</h1>
        <NewPeriodForm propertyId={id} tenants={data.tenants} />
      </div>
    </div>
  );
}
