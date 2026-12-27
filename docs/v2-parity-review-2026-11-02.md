# V2 Salary / Funds parity review — 2026-11-02

## User-reviewed deficiencies

The user compared the original app, approved `/v2-demo`, and the existing
`feature/v2-database-integration` staging Preview.

1. Salary Tools (Government Contributions, Freelancer Tax, Budget Tracker) was hidden in staging.
2. Recurring Defaults in the V2 demo/staging had collapsed the original Freelance,
   Bills, and Savings Goals modes into one incomplete form.
3. Bank Balance edit history was hidden in staging, although present in the demo.
4. User reported Electricity and Allowance acceptable at this stage (not an E2E test result).

## Changes prepared on feature/v2-schema-preparation

- `src/app/v2-demo/SalaryDemo.tsx` has one recurring-defaults dialog with
  Freelance / Bills / Savings Goals section tabs, section-specific fields,
  group salary-type gates, and per-item overrides. The salary Tools tab is visible
  for both demo and staging.
- `src/app/api/v2/staging/salary/route.ts` reads/saves each user's freelance,
  bill, and savings default settings, uses existing SubscriptionDefault and
  SavingsGoal tables, and applies compatible defaults when creating salary records.
  Existing salary records are not retroactively changed.
- `prisma/schema.prisma` adds `SalaryRecurringConfig` with `userId` as its
  primary key. The additive migration preserves original fields and can backfill
  the legacy Setting values **only when exactly one User exists**. On a multi-user
  copy the global legacy settings are not replicated across users; those users
  must configure their own recurring preferences in V2.
- `src/app/v2-demo/FundsDemo.tsx` now exposes bank edit history in staging;
  the prepared Funds API uses transactional BankBalanceEdit writes.
- `scripts/ensure-v2-staging-schema.mjs` remains a read-only, integration-branch-only
  build gate and requires the additional SalaryRecurringConfig table.

## Known differences / deferred validation

- Latest prepared changes are NOT deployed to the live integration Preview.
- The cloned staging database has NOT been verified as having the new migration.
- A successful GitHub CI does not prove authentication, persistence, responsive
  parity, or numerical accuracy in the deployed staging browser.
- Bank edit history begins with edits made after the table exists; earlier
  balance changes cannot be reconstructed.
- In the original, the 8% default allocation is `declaredSalary * 0.08` and
  the two other tax types use the configured fixed amount. V2 preserves this
  behavior; it does NOT claim to be a comprehensive tax engine.
- Existing bill and savings rows are preserved with their categories/payment
  method and individual override settings. UI edits are scoped to the owner.
- Changes to copied finance data should be limited to fictional test records,
  unless the user explicitly selects real staging records for editing.
- The user authorized staging database modifications and accepted that a second
  copy/backup of staging is optional. This does not authorize production changes.

## Next release gate

1. Read-only verification: confirm exact Turso staging DB identity, its schema,
   and whether `20261102000000_v2_staging_parity_fields` has been applied.
2. If not applied, execute only the reviewed additive
   `prisma/migrations/20261102000000_v2_staging_parity_fields/migration.sql`
   against that staging DB, not via generic apply-schema-to-remote scripts.
3. Register the migration in staging `_prisma_migrations` with the migration
   name and SHA256 checksum of the **exact** executed SQL file. Verify new table
   and columns and unchanged financial record counts.
4. Merge reviewed PR #1 into `feature/v2-database-integration`; deploy only
   the integration Preview, not `main` or Production.
5. Sign in to staging, compare to approved `/v2-demo` at desktop/mobile widths;
   check Salary Tools, 3 recurring modes, editable defaults, save/re-login,
   new salary auto-allocations, bank edit history, and owner isolation.
6. Mark parity work done only after authenticated user acceptance.

Links: [PR #1](https://github.com/nvs581/project-BuTA/pull/1)
and [Issue #2](https://github.com/nvs581/project-BuTA/issues/2).
