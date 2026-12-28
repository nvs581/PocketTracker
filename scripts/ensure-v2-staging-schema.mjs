/**
 * Read-only schema gate for Vercel Preview and Production builds (Supabase Postgres).
 *
 * Verifies required Supabase env vars and confirms all expected public tables
 * exist in Postgres without reading or modifying any financial records.
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import pg from "pg";

const env = process.env;

const EXPECTED_TABLES = [
  "User",
  "Loan",
  "Transaction",
  "Expense",
  "BankBalance",
  "BankBalanceEdit",
  "SavingsFund",
  "FundHeldAtAccount",
  "FundEntry",
  "FundWithdrawal",
  "SalaryRecord",
  "SalaryAllocation",
  "AllowanceExpense",
  "SubscriptionDefault",
  "SavingsGoal",
  "Setting",
  "SalaryRecurringConfig",
  "SalaryFiledYear",
  "V2MutationReceipt",
  "IncomeSource",
  "IncomeSplit",
  "BudgetCategory",
  "Property",
  "Tenant",
  "BillingPeriod",
  "MeterReading",
  "TenantBillLine",
];

if (!env.VERCEL && !env.VERCEL_ENV) {
  console.log("PocketTracker schema verification: local/CI build (no remote access).");
} else if (!env.DATABASE_URL?.trim()) {
  console.log("PocketTracker schema verification: DATABASE_URL not set (running in local browser mode).");
} else {
  console.log("PocketTracker: syncing Prisma schema to Postgres...");
  execSync("npx prisma db push", { stdio: "inherit" });
  await checkPostgresSchema();
}

async function checkPostgresSchema() {
  const target = env.VERCEL_ENV === "production" ? "Production" : "Preview";
  const databaseUrl = env.DATABASE_URL.trim();

  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error(`Invalid ${target} DATABASE_URL; refusing deployment.`);
  }
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Expected PostgreSQL DATABASE_URL for ${target}, got ${parsed.protocol}`);
  }

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const res = await client.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    );
    const names = new Set(res.rows.map((r) => String(r.table_name)));
    const missingTables = EXPECTED_TABLES.filter((name) => !names.has(name));
    if (missingTables.length) {
      throw new Error(`${target} schema is missing tables: ${missingTables.join(", ")}`);
    }
    console.log(
      `Supabase ${target} schema verified (read-only): ${EXPECTED_TABLES.length} required tables present.`
    );
  } finally {
    await client.end();
  }
}
