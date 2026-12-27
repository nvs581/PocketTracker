// One-off migration: pulls real data from the old app's Turso database
// (auth-scoped, per-user) into this rebuild's schema (no auth, no userId).
//
// Requires OLD_DATABASE_URL + OLD_TURSO_AUTH_TOKEN (read-only token strongly
// recommended) and DATABASE_URL (+ TURSO_AUTH_TOKEN if remote) in .env.
// See docs/database-setup.md for how to obtain those.
//
// Usage:
//   node scripts/migrate-old-data.mjs           # actually writes
//   node scripts/migrate-old-data.mjs --dry-run # prints counts only, no writes
//
// Intentionally NOT run as part of any npm script — this is meant to be run
// once, by hand, after reviewing what it does.

import "dotenv/config";
import { createClient } from "@libsql/client";

const DRY_RUN = process.argv.includes("--dry-run");

const { OLD_DATABASE_URL, OLD_TURSO_AUTH_TOKEN, DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;

if (!OLD_DATABASE_URL || !OLD_TURSO_AUTH_TOKEN) {
  console.error(
    "Missing OLD_DATABASE_URL / OLD_TURSO_AUTH_TOKEN in .env.\n" +
      "See docs/database-setup.md Part 1 for how to get these from your old app's Turso database."
  );
  process.exit(1);
}

const oldClient = createClient({ url: OLD_DATABASE_URL, authToken: OLD_TURSO_AUTH_TOKEN });
const newClient = createClient({
  url: DATABASE_URL ?? "file:./dev.db",
  authToken: TURSO_AUTH_TOKEN,
});

// Skipped entirely:
// - User / VerificationCode: auth-only, this rebuild has no auth.
// - PersonalLoan / OtherCompensation: not rebuilt yet ("My Loans" is still
//   coming soon) — their old data is left untouched on the old database so
//   it can be migrated later once that feature exists.

// Default date-like column names. NOTE: some column names are reused across
// tables with a different type (e.g. FundEntry.month is an Int 1-12, not a
// date) — pass a table-specific `dateColumns` override in that case rather
// than relying on this default set.
const DEFAULT_DATE_COLUMNS = new Set([
  "createdAt",
  "updatedAt",
  "transactionDate",
  "date",
  "completedAt",
  "month",
  "dateReceived",
  "subscribedAt",
]);

function normalizeValue(col, value, dateColumns) {
  if (value === null || value === undefined) return null;
  if (!dateColumns.has(col)) return value;
  // Old Prisma/libsql setup may have stored dates as ISO strings or as
  // unix-ms numbers depending on adapter version — normalize to ISO either
  // way so it round-trips correctly through this project's own adapter.
  const d = typeof value === "number" ? new Date(value) : new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toISOString();
}

async function copyTable(table, { columns, filterRow, newTable = table, dateColumns = DEFAULT_DATE_COLUMNS }) {
  const old = await oldClient.execute(`SELECT * FROM "${table}"`);
  const rows = filterRow ? old.rows.filter(filterRow) : old.rows;

  console.log(`${table} -> ${newTable}: ${rows.length} row(s)`);
  if (DRY_RUN || rows.length === 0) return;

  const placeholders = columns.map(() => "?").join(", ");
  const sql = `INSERT INTO "${newTable}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders})`;

  for (const row of rows) {
    const args = columns.map((c) => normalizeValue(c, row[c], dateColumns));
    await newClient.execute({ sql, args });
  }
}

async function main() {
  console.log(DRY_RUN ? "Dry run — no writes will happen.\n" : "Migrating...\n");

  await copyTable("Loan", {
    columns: [
      "id",
      "name",
      "middleman",
      "principal",
      "remainingBalance",
      "interestRate",
      "status",
      "loanType",
      "fromBalance",
      "createdAt",
      "updatedAt",
      "completedAt",
    ],
  });

  await copyTable("Transaction", {
    columns: ["id", "loanId", "type", "amount", "transactionDate", "notes", "createdAt"],
  });

  await copyTable("Expense", {
    columns: [
      "id",
      "name",
      "amount",
      "principalAmount",
      "date",
      "status",
      "source",
      "loanId",
      "createdAt",
      "updatedAt",
    ],
  });

  await copyTable("BankBalance", {
    columns: ["id", "bankName", "amount", "createdAt", "updatedAt"],
  });

  await copyTable("SavingsFund", {
    columns: ["id", "name", "code", "color", "goal", "perMonth", "order", "createdAt", "updatedAt"],
  });

  await copyTable("FundHeldAtAccount", {
    columns: ["id", "fundId", "name", "rate"],
  });

  await copyTable("FundEntry", {
    columns: ["id", "fundId", "year", "month", "amount", "heldAtId", "createdAt"],
    dateColumns: new Set(["createdAt"]), // year/month are ints here, not dates
  });

  await copyTable("FundWithdrawal", {
    columns: ["id", "fundId", "amount", "heldAtId", "note", "date", "createdAt"],
  });

  await copyTable("SalaryRecord", {
    columns: [
      "id",
      "amount",
      "month",
      "dateReceived",
      "frequency",
      "salaryType",
      "period",
      "notes",
      "status",
      "createdAt",
    ],
  });

  await copyTable("SalaryAllocation", {
    columns: [
      "id",
      "salaryRecordId",
      "category",
      "customCategory",
      "amount",
      "paymentMethod",
      "onlineProvider",
      "destination",
      "notes",
      "date",
      "createdAt",
      "loanId",
      "loanTransactionId",
    ],
  });

  await copyTable("SubscriptionDefault", {
    columns: ["id", "name", "amount", "category", "paymentMethod", "subscribedAt", "createdAt"],
  });

  await copyTable("SavingsGoal", {
    columns: ["id", "name", "amount", "category", "paymentMethod", "createdAt", "updatedAt"],
  });

  // Only known keys this rebuild actually reads (see src/lib/actions.ts
  // getSettingsMap) — skips old per-user keys like "supposedBalance_{userId}"
  // that this rebuild computes on the fly instead of storing.
  const KNOWN_SETTING_KEYS = new Set([
    "freelance_salary_type",
    "bills_salary_type",
    "savings_salary_type",
    "freelance_sss",
    "freelance_philhealth",
    "freelance_pagibig",
    "freelance_tax_type",
    "freelance_tax_amount",
    "freelance_tax_declared_salary",
    "freelance_payment_method",
  ]);
  await copyTable("Setting", {
    columns: ["key", "value"],
    filterRow: (row) => KNOWN_SETTING_KEYS.has(row.key),
  });

  await copyTable("IncomeSource", {
    columns: ["id", "name", "order", "createdAt", "updatedAt"],
  });

  await copyTable("IncomeSplit", {
    columns: ["id", "sourceId", "label", "amount"],
  });

  await copyTable("BudgetCategory", {
    columns: ["id", "sourceId", "name", "hex", "mode", "value", "cutoffSplitCount"],
  });

  console.log(DRY_RUN ? "\nDry run complete." : "\nMigration complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => {
    oldClient.close();
    newClient.close();
  });
