# Project BuTA V2 — Production Cutover (existing live Turso, no data copy)

**Status: DRAFT / BLOCKED ON LIVE DATABASE BACKUP AND SCHEMA AUDIT.**

The user has authorized planning the Production launch. These preparations DO NOT authorize overwriting any finance records, copying the staging database to Production, or applying SQL without first verifying the source database and a recovery point.

## Release identity and current Production
- Production Git branch: `main` (previous stable SHA `151a3ee9f983895f18ead57176251c80a0d5e907`).
- Current known-good Production deployment: `dpl_HcGcs37fuVCZXPJrPwWp3rzkWsrW`; record the active Vercel alias as part of cutover.
- Release PR: `release/v2-production-cutover` into `main`.
- Staging Preview: `feature/v2-database-integration`. It uses its own copied/test database and `STAGING_*` credentials.
- Live Production: existing `DATABASE_URL` and `TURSO_AUTH_TOKEN` in Vercel Production, and existing `SESSION_SECRET`. No replacement required.
- **Do not copy staging records, migrations table, or its Turso token to Production.** Valid edits made during staging testing do not automatically appear in Production. Reconcile any intentional staging-only finance changes manually, record by record, after go-live.

## Required gate A — fresh live backup, and recovery proof (DO FIRST)
- [ ] Identify the actual live DB using Turso dashboard and Vercel Production configuration, without sharing or copying credentials into chat.
- [ ] Create a **new** independently named Turso branch/snapshot of the **live database today**, not from the stale V2 staging clone.
- [ ] Verify the new backup appears as a separate Turso database, and check `User`, `Loan`, `SalaryRecord`, `BankBalance`, `Property` and `AllowanceExpense` record counts against live in read-only queries. Keep counts in private release notes.
- [ ] Confirm restore path by opening the new branch's SQL Console and checking schema/data metadata. Prefer a separate recovery database for any restore drill; never overwrite live merely to test rollback.
- [ ] Keep the backup untouched through deployment. Do not paste personal financial rows in GitHub or this chat.

Turso CLI (if supported by the installed cloud CLI):
```bash
turso db list
turso db branch <LIVE_DATABASE_NAME> <NEW_BACKUP_DATABASE_NAME>
```
Choose a unique backup name like `project-buta-before-v2-20261107`. Never use the existing `project-buta-v2-staging` as backup.

## Required gate B — read-only live schema inspection
Open **live Production database**, not V2 staging, in Turso SQL Console.

```sql
SELECT migration_name, finished_at, rolled_back_at
FROM "_prisma_migrations"
ORDER BY migration_name;

SELECT COUNT(*) AS live_user_count FROM "User";

SELECT name, type, "notnull", dflt_value
FROM pragma_table_info('VerificationCode') WHERE name='failedAttempts';

SELECT name FROM sqlite_master
WHERE type='table'
AND name IN ('BankBalanceEdit','SalaryFiledYear','SalaryRecurringConfig','V2MutationReceipt')
ORDER BY name;
```

Expected baseline for an untouched original Production database: **eight legacy migrations** and no V2 added tables or OTP attempt column. This must be confirmed from the real Production SQL Console; do not assume or delete existing objects if the baseline differs.

The V2 parity migration copies original global Salary recurring settings **only when the database has exactly one user**. With more than one user, stop and review per-user defaults before applying migration.

## Required gate C — additive schema migration, after backup and baseline audit
Two migrations exist in the reviewed release source:
1. `prisma/migrations/20261102000000_v2_staging_parity_fields/migration.sql`: four nullable Salary deduction columns; new edit history, filing-year, recurring-config and mutation-receipt tables; conditional recurring defaults migration. SQL is additive but **must be re-reviewed against live schema and user-count**, especially if multiple users exist.
2. `prisma/migrations/20261107000000_auth_otp_attempt_limit/migration.sql`: `VerificationCode.failedAttempts INTEGER NOT NULL DEFAULT 0`.

**Do not run `prisma migrate deploy` against Production in Vercel build.** After confirming the snapshot, apply the exact reviewed SQL in order using an explicit controlled release operation. Register each one in `_prisma_migrations` with its real SHA256 checksum and completed/rollback status **only after its SQL has fully succeeded**. Never invent a checksum, apply the migration twice, or copy the entire staging `_prisma_migrations` table.

Verify:
```sql
SELECT migration_name, finished_at, rolled_back_at
FROM "_prisma_migrations"
WHERE migration_name IN (
  '20261102000000_v2_staging_parity_fields',
  '20261107000000_auth_otp_attempt_limit'
);
SELECT name FROM sqlite_master WHERE type='table'
  AND name IN ('BankBalanceEdit','SalaryFiledYear','SalaryRecurringConfig','V2MutationReceipt');
SELECT name FROM pragma_table_info('VerificationCode')
  WHERE name='failedAttempts';
```
The names, migration row success and all expected columns must match; compare financial record counts to pre-migration baseline.

## Required gate D — production code build and activation
- [ ] V2 production code uses only live Production variables; Preview uses only staging variables. Production cannot use a host whose name includes `v2-staging`.
- [ ] Release PR CI passes Vitest, isolated SQLite ownership/OTP/retry tests, lint, and Next.js build (against disposable DB).
- [ ] The reviewed Vercel Production build gate reads only schema/metadata and blocks release if required migrations/columns are absent.
- [ ] Merge production release PR to `main` only after gates A–C complete. Expect a Production Vercel build from `main`.
- [ ] Verify Production deployment is READY, health endpoint responds connected/ready, `/` redirects to `/v2`, and login redirects to the same canonical live V2 route.
- [ ] Test read-only access and then carefully selected, reversible *fictional* record operations in the live database, one module at a time. Do not seed or reset user records.
- [ ] Compare all live financial summaries and counts pre/post and verify user account isolation. Monitor unauthorized access, login rate limiting, transaction retries and DB errors.

## Rollback
- **Code rollback**: restore the pre-V2 Production deployment, `dpl_HcGcs37fuVCZXPJrPwWp3rzkWsrW`, using Vercel's Production rollback workflow. Check it actually activates the Production alias. This does **not** roll back database changes.
- **Schema**: both migrations are additive; keep new columns/tables on code rollback. Dropping tables/columns could delete newly created V2 records and is **not** an automatic rollback step.
- **Data recovery**: recover into a separate Turso database from the verified snapshot, reconcile legitimate writes made since the snapshot, and explicitly approve any credential cutover. Never restore old backup over active Production without examining post-snapshot transactions.

No live SQL or Production merge should occur before verified backup and schema inspection.
