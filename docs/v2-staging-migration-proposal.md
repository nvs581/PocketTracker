# V2 staging-only schema extension proposal — NOT APPLIED

This document is a **reviewable draft**, not an executable Vercel build step.
The existing `project-buta-v2-staging-*.turso.io` copy is the only hosted
integration target. Never pass generic production credentials to this SQL.

## Why changes are needed

1. Approved V2 Salary records include four optional payslip deductions. Current
   `SalaryRecord` has no columns for them.
2. Approved V2 Funds bank balance editor includes persistent history of previous
   and new values. Current `BankBalance` stores only its latest amount.
3. Approved Salary freelancer tax planner tracks filing years per account. The
   legacy `Setting` model is global, not user-owned.
4. Write recovery needs an idempotency receipt to distinguish an already-applied
   mutation from one that can safely be retried.

## Proposed additive SQLite SQL (for review; do not execute yet)

```sql
ALTER TABLE "SalaryRecord" ADD COLUMN "sssCentavos" INTEGER;
ALTER TABLE "SalaryRecord" ADD COLUMN "philhealthCentavos" INTEGER;
ALTER TABLE "SalaryRecord" ADD COLUMN "pagibigCentavos" INTEGER;
ALTER TABLE "SalaryRecord" ADD COLUMN "taxCentavos" INTEGER;

CREATE TABLE "BankBalanceEdit" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  "bankBalanceId" INTEGER NOT NULL,
  "previousName" TEXT NOT NULL,
  "previousAmountCentavos" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "amountCentavos" INTEGER NOT NULL,
  "editedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("bankBalanceId") REFERENCES "BankBalance"("id") ON DELETE CASCADE
);
CREATE INDEX "BankBalanceEdit_bankBalanceId_editedAt_idx"
  ON "BankBalanceEdit"("bankBalanceId", "editedAt");

CREATE TABLE "SalaryFiledYear" (
  "id" INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
  "userId" INTEGER NOT NULL,
  "year" INTEGER NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "SalaryFiledYear_userId_year_key"
  ON "SalaryFiledYear"("userId", "year");

CREATE TABLE "V2MutationReceipt" (
  "id" TEXT PRIMARY KEY NOT NULL,
  "userId" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "response" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE
);
CREATE INDEX "V2MutationReceipt_userId_createdAt_idx"
  ON "V2MutationReceipt"("userId", "createdAt");
```

## Important constraints

- Salary deduction columns must be **nullable**: NULL means no historical
  information was entered, whereas 0 means the user explicitly entered zero.
- Existing monetary Float values and Electricity integer-centavo rows remain
  untouched. New centavo values must be checked for safe-integer range.
- This draft has not been applied and corresponding Prisma models/migration
  folders have not been committed. No staging write should depend on the new
  schema until the reviewed migration is successfully applied.
- A safe migration process must verify the target hostname, the *exact* staging
  database identity and migration history. Generic
  `scripts/apply-schema-to-remote.mjs` is **not** safe for this purpose.
- Before execution: create/verify a recoverable staging snapshot, test SQL and
  rollback on a disposable DB, get explicit migration execution approval,
  apply the SQL to staging only, verify columns and unchanged financial
  record counts, then deploy the Prisma model and app changes.
- No automatic migrations during `prebuild`. The current prebuild remains
  read-only.

## App implementation after migration

- Salary record CRUD reads and writes the four nullable fields.
- Funds bank edits add immutable history rows transactionally with the balance update.
- Salary Tools retains per-user filed-year history.
- Idempotent operations store the complete result atomically with their writes,
  so that reconnecting/retrying cannot double-record loan, allocation, expense,
  or deposit actions.
- Authenticated integration tests verify transaction atomicity, ownership,
  migrations, failed responses, concurrent writes, and correct retry behavior.

This document does not authorize mutation of the staging clone.
