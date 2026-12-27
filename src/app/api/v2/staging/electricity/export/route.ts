import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/session";
import { isV2Deployment } from "@/lib/v2-staging-config";
import { getElectricityExportRows } from "@/lib/queries";
import { centavosToPhp } from "@/lib/electricity-calc";

const STRATEGY_LABELS: Record<string, string> = {
  MAIN_TENANT_RESIDUAL: "One tenant is the main meter",
  SHARED_LOSS_SPLIT: "All tenants share one main meter",
};

export async function GET() {
  if (!isV2Deployment()) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }
  const session = await getSessionPayload();
  if (!session) return NextResponse.json({ error: "Sign in before exporting." }, { status: 401 });
  const rows = await getElectricityExportRows(session.userId);

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Electricity Bills");

  sheet.columns = [
    { header: "Property", key: "property", width: 22 },
    { header: "Billing Mode", key: "strategy", width: 24 },
    { header: "Month", key: "month", width: 12 },
    { header: "Tenant", key: "tenant", width: 18 },
    { header: "Cumulative Reading (kWh)", key: "cumulativeKwh", width: 20 },
    { header: "kWh Used", key: "kwhUsed", width: 12 },
    { header: "Loss Share (kWh)", key: "lossShareKwh", width: 16 },
    { header: "Tenant Bill (PHP)", key: "finalBillPhp", width: 16 },
    { header: "Payment Status", key: "paymentStatus", width: 14 },
    { header: "Period Total Bill (PHP)", key: "totalBillPhp", width: 20 },
    { header: "Period Total kWh", key: "totalKwh", width: 16 },
    { header: "Payment Method", key: "paymentMethod", width: 14 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const r of rows) {
    sheet.addRow({
      property: r.propertyName,
      strategy: STRATEGY_LABELS[r.strategy] ?? r.strategy,
      month: r.month.toISOString().slice(0, 7),
      tenant: r.tenantName,
      cumulativeKwh: r.cumulativeKwh === null ? "" : Number(r.cumulativeKwh.toFixed(2)),
      kwhUsed: Number(r.kwhUsed.toFixed(2)),
      lossShareKwh: Number(r.lossShareKwh.toFixed(2)),
      finalBillPhp: Number(centavosToPhp(r.finalBillCentavos).toFixed(2)),
      paymentStatus: r.paymentStatus,
      totalBillPhp: Number(centavosToPhp(r.totalBillCentavos).toFixed(2)),
      totalKwh: r.totalKwh,
      paymentMethod: r.paymentMethod ?? "",
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const filename = `electricity-bills-${new Date().toISOString().slice(0, 10)}.xlsx`;

  return new NextResponse(Buffer.from(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
