import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getPropertyDetail,
  getActiveBillingPeriods,
  getArchivedBillingPeriods,
  getTrashedBillingPeriods,
} from "@/lib/queries";
import { verifySession } from "@/lib/dal";
import { formatMonth } from "@/lib/format";
import {
  updateTenantStartingReading,
  renameProperty,
  renameTenant,
  archiveProperty,
  trashProperty,
  restoreProperty,
  permanentDeleteProperty,
} from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import BillingHistoryTabs from "@/components/electricity/BillingHistoryTabs";

const STRATEGY_LABELS: Record<string, string> = {
  MAIN_TENANT_RESIDUAL: "One tenant is the main meter",
  SHARED_LOSS_SPLIT: "All tenants share one main meter",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500";

function HeaderActions({ propertyId, status }: { propertyId: number; status: string }) {
  if (status === "active") {
    return (
      <div className="flex items-center gap-2">
        <form action={archiveProperty.bind(null, propertyId)}>
          <SubmitButton
            pendingText="Archiving…"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            Archive
          </SubmitButton>
        </form>
        <ConfirmDelete label="Trash" onConfirm={trashProperty.bind(null, propertyId)} />
      </div>
    );
  }

  if (status === "archived") {
    return (
      <div className="flex items-center gap-2">
        <form action={restoreProperty.bind(null, propertyId)}>
          <SubmitButton
            pendingText="Restoring…"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
          >
            Restore
          </SubmitButton>
        </form>
        <ConfirmDelete label="Trash" onConfirm={trashProperty.bind(null, propertyId)} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <form action={restoreProperty.bind(null, propertyId)}>
        <SubmitButton
          pendingText="Restoring…"
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
        >
          Restore
        </SubmitButton>
      </form>
      <ConfirmDelete label="Delete Forever" onConfirm={permanentDeleteProperty.bind(null, propertyId)} />
    </div>
  );
}

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ propertyId: string }>;
}) {
  const { propertyId } = await params;
  const id = Number(propertyId);
  const { userId } = await verifySession();
  const property = await getPropertyDetail(id, userId);
  if (!property) notFound();

  const [activePeriods, archivedPeriods, trashedPeriods] = await Promise.all([
    getActiveBillingPeriods(id, userId),
    getArchivedBillingPeriods(id, userId),
    getTrashedBillingPeriods(id, userId),
  ]);

  return (
    <div className="space-y-6">
      <Link
        href="/electricity"
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        ← All properties
      </Link>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{property.name}</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{STRATEGY_LABELS[property.strategy]}</p>
          <details className="mt-1">
            <summary className="cursor-pointer text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Rename
            </summary>
            <form action={renameProperty.bind(null, id)} className="mt-2 flex items-center gap-2">
              <input
                type="text"
                name="name"
                defaultValue={property.name}
                required
                className={`${inputClass} w-56`}
              />
              <SubmitButton
                pendingText="Saving…"
                className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
              >
                Save
              </SubmitButton>
            </form>
          </details>
        </div>
        <HeaderActions propertyId={id} status={property.status} />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-4">Tenants</h2>
        <div className="space-y-3">
          {property.tenants.map((tenant) => {
            const mostRecent = tenant.readings[0];
            return (
              <div
                key={tenant.id}
                className="rounded-lg border border-slate-200 dark:border-slate-700 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-white">
                      {tenant.name}
                      {tenant.isMainMeterHolder && (
                        <span className="ml-2 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 text-xs font-medium">
                          main meter
                        </span>
                      )}
                    </p>
                    {tenant.isMainMeterHolder ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        no submeter -- bill is whatever&apos;s left after the others
                      </p>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Starting reading: {tenant.startingReading ?? "not set"}
                        {mostRecent && <> · Most recent recorded: {mostRecent.cumulativeKwh} ({formatMonth(mostRecent.billingPeriod.month)})</>}
                      </p>
                    )}
                  </div>
                  {tenant.isMainMeterHolder ? (
                    <details className="w-full sm:w-auto">
                      <summary className="cursor-pointer text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                        Rename
                      </summary>
                      <form
                        action={renameTenant.bind(null, tenant.id, id)}
                        className="mt-2 flex items-center gap-2"
                      >
                        <input
                          type="text"
                          name="name"
                          defaultValue={tenant.name}
                          required
                          className={`${inputClass} w-40`}
                        />
                        <SubmitButton
                          pendingText="Saving…"
                          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
                        >
                          Save
                        </SubmitButton>
                      </form>
                    </details>
                  ) : (
                    <details className="w-full sm:w-auto">
                      <summary className="cursor-pointer text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                        Edit name / starting reading
                      </summary>
                      <div className="mt-2 flex flex-wrap items-center gap-3">
                        <form
                          action={renameTenant.bind(null, tenant.id, id)}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            name="name"
                            defaultValue={tenant.name}
                            required
                            className={`${inputClass} w-40`}
                          />
                          <SubmitButton
                            pendingText="Saving…"
                            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
                          >
                            Save name
                          </SubmitButton>
                        </form>
                        <form
                          action={updateTenantStartingReading.bind(null, tenant.id, id)}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="number"
                            step="0.01"
                            name="startingReading"
                            defaultValue={tenant.startingReading ?? ""}
                            required
                            className={`${inputClass} w-40`}
                          />
                          <SubmitButton
                            pendingText="Saving…"
                            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors"
                          >
                            Save reading
                          </SubmitButton>
                        </form>
                      </div>
                    </details>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <BillingHistoryTabs
        propertyId={id}
        active={activePeriods}
        archived={archivedPeriods}
        trashed={trashedPeriods}
      />
    </div>
  );
}
