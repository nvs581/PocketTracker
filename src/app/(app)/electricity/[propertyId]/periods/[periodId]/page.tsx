import Link from "next/link";
import { notFound } from "next/navigation";
import { getPeriodDetail } from "@/lib/queries";
import { verifySession } from "@/lib/dal";
import { formatCurrency, formatMonth } from "@/lib/format";
import { centavosToPhp } from "@/lib/electricity-calc";
import {
  setTenantPaymentStatus,
  archiveBillingPeriod,
  trashBillingPeriod,
  restoreBillingPeriod,
  permanentDeleteBillingPeriod,
} from "@/lib/actions";
import ConfirmDelete from "@/components/ConfirmDelete";
import SubmitButton from "@/components/SubmitButton";
import EditPeriodTotalsForm from "@/components/electricity/EditPeriodTotalsForm";

const STATUS_STYLES: Record<string, string> = {
  PAID: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  PARTIAL: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  UNPAID: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
};

const STATUSES = ["UNPAID", "PARTIAL", "PAID"] as const;

function PeriodHeaderActions({ propertyId, periodId, status }: { propertyId: number; periodId: number; status: string }) {
  if (status === "active") {
    return (
      <div className="flex items-center gap-2">
        <form action={archiveBillingPeriod.bind(null, periodId, propertyId)}>
          <SubmitButton
            pendingText="Archiving…"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
          >
            Archive
          </SubmitButton>
        </form>
        <ConfirmDelete label="Trash" onConfirm={trashBillingPeriod.bind(null, periodId, propertyId)} />
      </div>
    );
  }

  if (status === "archived") {
    return (
      <div className="flex items-center gap-2">
        <form action={restoreBillingPeriod.bind(null, periodId, propertyId)}>
          <SubmitButton
            pendingText="Restoring…"
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
          >
            Restore
          </SubmitButton>
        </form>
        <ConfirmDelete label="Trash" onConfirm={trashBillingPeriod.bind(null, periodId, propertyId)} />
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <form action={restoreBillingPeriod.bind(null, periodId, propertyId)}>
        <SubmitButton
          pendingText="Restoring…"
          className="rounded-lg px-3 py-1.5 text-sm font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition-colors"
        >
          Restore
        </SubmitButton>
      </form>
      <ConfirmDelete label="Delete Forever" onConfirm={permanentDeleteBillingPeriod.bind(null, periodId, propertyId)} />
    </div>
  );
}

export default async function PeriodDetailPage({
  params,
}: {
  params: Promise<{ propertyId: string; periodId: string }>;
}) {
  const { propertyId, periodId } = await params;
  const pId = Number(propertyId);
  const perId = Number(periodId);
  const { userId } = await verifySession();
  const detail = await getPeriodDetail(perId, pId, userId);
  if (!detail) notFound();

  const { property, period, lines, totals } = detail;
  const isSharedLossSplit = property.strategy === "SHARED_LOSS_SPLIT";

  return (
    <div className="space-y-6">
      <Link
        href={`/electricity/${pId}`}
        className="inline-flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
      >
        ← {property.name}
      </Link>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{formatMonth(period.month)}</h1>
        </div>
        <div className="flex items-center gap-3">
          {totals.allPaid ? (
            <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-xs font-medium">
              Fully paid
            </span>
          ) : (
            <span className="rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 px-2.5 py-1 text-xs font-medium">
              {lines.filter((l) => l.paymentStatus === "PAID").length}/{lines.length} paid
            </span>
          )}
          <PeriodHeaderActions propertyId={pId} periodId={perId} status={period.status} />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total bill</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              {formatCurrency(centavosToPhp(period.totalBillCentavos))}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total kWh</p>
            <p className="font-semibold text-slate-900 dark:text-white">{period.totalKwh} kWh</p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Rate</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              {period.totalKwh > 0
                ? `${formatCurrency(centavosToPhp(period.totalBillCentavos) / period.totalKwh)}/kWh`
                : "—"}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Payment method</p>
            <p className="font-semibold text-slate-900 dark:text-white">{period.paymentMethod ?? "Not set"}</p>
          </div>
        </div>

        <EditPeriodTotalsForm
          periodId={perId}
          propertyId={pId}
          totalBillCentavos={period.totalBillCentavos}
          totalKwh={period.totalKwh}
          paymentMethod={period.paymentMethod}
          onlineProvider={period.onlineProvider}
        />
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
        <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100 mb-4">Per-tenant breakdown</h2>
        <div className="overflow-x-auto -mx-5">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="text-left text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                <th className="px-5 py-2">Tenant</th>
                {isSharedLossSplit ? (
                  <>
                    <th className="px-5 py-2">Original kWh</th>
                    <th className="px-5 py-2">Bill Before Adj.</th>
                    <th className="px-5 py-2">kWh Added</th>
                    <th className="px-5 py-2">Actual kWh Share</th>
                    <th className="px-5 py-2">Final Bill</th>
                  </>
                ) : (
                  <>
                    <th className="px-5 py-2">kWh Used</th>
                    <th className="px-5 py-2">Loss Share</th>
                    <th className="px-5 py-2">Bill</th>
                  </>
                )}
                <th className="px-5 py-2">Payment Status</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.id} className="border-t border-slate-100 dark:border-slate-700">
                  <td className="px-5 py-3 font-medium text-slate-900 dark:text-white">{line.tenantName}</td>
                  {isSharedLossSplit ? (
                    <>
                      <td className="px-5 py-3">
                        {line.kwhUsed.toFixed(2)} kWh{" "}
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          ({(line.usageSharePercent * 100).toFixed(1)}% of total)
                        </span>
                      </td>
                      <td className="px-5 py-3">{formatCurrency(centavosToPhp(line.baseBillCentavos))}</td>
                      <td className="px-5 py-3">
                        +{line.lossShareKwh.toFixed(2)} kWh{" "}
                        <span className="text-xs text-slate-400 dark:text-slate-500">
                          (+{(totals.lossAddPercent * 100).toFixed(1)}%)
                        </span>
                      </td>
                      <td className="px-5 py-3">{line.actualKwhShareKwh.toFixed(2)} kWh</td>
                      <td className="px-5 py-3 font-medium">
                        {formatCurrency(centavosToPhp(line.finalBillCentavos))}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="px-5 py-3">{line.kwhUsed.toFixed(2)} kWh</td>
                      <td className="px-5 py-3 text-slate-400 dark:text-slate-500">—</td>
                      <td className="px-5 py-3 font-medium">
                        {formatCurrency(centavosToPhp(line.finalBillCentavos))}
                      </td>
                    </>
                  )}
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-1.5">
                      {STATUSES.map((status) => (
                        <form key={status} action={setTenantPaymentStatus.bind(null, line.id, perId, pId, status)}>
                          <SubmitButton
                            disabled={line.paymentStatus === status}
                            className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                              line.paymentStatus === status
                                ? STATUS_STYLES[status]
                                : "text-slate-400 dark:text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"
                            }`}
                          >
                            {status === "PAID" ? "Paid" : status === "PARTIAL" ? "Partial" : "Unpaid"}
                          </SubmitButton>
                        </form>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {isSharedLossSplit && (
          <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
            Original kWh is each tenant&apos;s own metered usage as a share of everyone&apos;s combined usage that
            period -- it varies per tenant. The kWh Added percentage ({(totals.lossAddPercent * 100).toFixed(2)}% of
            each tenant&apos;s own usage) is the same for every tenant this period, since the loss is allocated
            proportionally -- that&apos;s expected, not a bug.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          {isSharedLossSplit && (
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total before adjustment</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {formatCurrency(centavosToPhp(totals.totalBaseBillCentavos))}
              </p>
            </div>
          )}
          {isSharedLossSplit && (
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Loss</p>
              <p className="font-semibold text-slate-900 dark:text-white">
                {totals.totalLossKwh.toFixed(2)} kWh · {formatCurrency(centavosToPhp(totals.lossCentavos))}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Total final bill</p>
            <p className="font-semibold text-slate-900 dark:text-white">
              {formatCurrency(centavosToPhp(totals.totalFinalCentavos))}
            </p>
          </div>
          <div className="flex items-end">
            {totals.matches ? (
              <span className="rounded-full bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 text-xs font-medium">
                ✅ Matches receipt
              </span>
            ) : (
              <span className="rounded-full bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 px-2.5 py-1 text-xs font-medium">
                ✗ Doesn&apos;t match
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
