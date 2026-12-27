import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isV2Deployment } from "@/lib/v2-staging-config";

export const dynamic = "force-dynamic";

/**
 * Read-only health check. Reports no database credentials, records, or
 * user-identifying information, and never writes to either database.
 */
export async function GET() {
  if (!isV2Deployment()) {
    return NextResponse.json({ status: "not_found" }, { status: 404 });
  }

  const headers = { "Cache-Control": "no-store" };
  try {
    const tables = await prisma.$queryRaw<Array<{ name: string }>>`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name = 'User'
    `;
    return NextResponse.json({
      status: "connected",
      schema: tables.length ? "ready" : "not_initialized",
    }, { headers });
  } catch {
    return NextResponse.json({
      status: "unavailable",
      action: "Check the staging credentials and database access.",
    }, { status: 503, headers });
  }
}
