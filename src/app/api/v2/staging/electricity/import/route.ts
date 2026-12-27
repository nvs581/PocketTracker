import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { importElectricityBackup } from "@/lib/actions";
import { isV2Deployment } from "@/lib/v2-staging-config";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const errorResponse = (error: string, status = 400) =>
  NextResponse.json({ error }, { status, headers });
const expectedHeaders = [
  "Property", "Billing Mode", "Month", "Tenant", "Cumulative Reading (kWh)",
  "kWh Used", "Loss Share (kWh)", "Tenant Bill (PHP)", "Payment Status",
  "Period Total Bill (PHP)", "Period Total kWh", "Payment Method",
];
const text = (value: ExcelJS.CellValue): string =>
  value === null || value === undefined ? "" : String(value).trim();

export async function POST(request: NextRequest) {
  if (!isV2Deployment()) {
    return errorResponse("Not found.", 404);
  }
  const session = await getSessionPayload();
  if (!session) return errorResponse("Sign in before importing.", 401);
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 5_000_000 ||
      !file.name.toLowerCase().endsWith(".xlsx")) {
    return errorResponse("Choose an Excel backup (.xlsx) smaller than 5 MB.");
  }
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    return errorResponse("The workbook is invalid. Choose an export created by this app.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount < 2 || sheet.rowCount > 5001) {
    return errorResponse("The backup must have 1–5000 populated rows.");
  }
  const actualHeaders = expectedHeaders.map((_, index) => text(sheet.getRow(1).getCell(index + 1).value));
  if (actualHeaders.join("|") !== expectedHeaders.join("|")) {
    return errorResponse("The column headers do not match the original Electricity export.");
  }
  const properties = new Set<string>();
  let count = 0;
  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    if (!row.hasValues) continue;
    const name = text(row.getCell(1).value);
    const strategy = text(row.getCell(2).value);
    const month = text(row.getCell(3).value);
    const tenant = text(row.getCell(4).value);
    if (!name || name.length > 120 || !tenant || tenant.length > 120 ||
        !["One tenant is the main meter", "All tenants share one main meter"].includes(strategy) ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
        !["UNPAID", "PARTIAL", "PAID"].includes(text(row.getCell(9).value) || "UNPAID")) {
      return errorResponse("Invalid Electricity backup at row " + rowNumber + ".");
    }
    properties.add(name);
    count++;
  }
  if (!count || properties.size > 100) return errorResponse("Backup has no rows or too many properties.");
  const conflicts = await prisma.property.findMany({
    where: { userId: session.userId, name: { in: [...properties] } },
    select: { name: true },
  });
  if (conflicts.length) {
    return errorResponse("A property already exists with this name: " +
      conflicts.map((item) => item.name).join(", ") + ". Existing data will not be overwritten.");
  }
  if (form.get("confirm") !== "true") {
    return NextResponse.json({ preview: {
      properties: [...properties], propertyCount: properties.size, rowCount: count,
    } }, { headers });
  }
  // The original importer validates structure, recalculates bills and saves
  // everything in one DB transaction. Never run it on Production.
  try {
    const result = await importElectricityBackup(form);
    if (result.error) return errorResponse(result.error);
    return NextResponse.json({
      imported: result.imported, warnings: result.warnings ?? [],
    }, { headers });
  } catch {
    return errorResponse("Import failed. No success confirmation was recorded.", 503);
  }
}
