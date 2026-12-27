# BuTA V2 — release readiness and rollback runbook

**Status:** PRE-PRODUCTION CHECKLIST. A passing build is not production authorization.
**Protected branch/database:** `main` / production Turso database; no merge, production deploy, production SQL or credentials are allowed in this phase.
**Current Preview branch:** `feature/v2-database-integration`; all V2 API handlers must retain per-user ownership filters.

## What the hardening PR implements
- Login: HMAC-hashed six-digit codes; 60-second send cooldown and max 3 sends per email in 15 minutes (database-backed), five invalid guesses per issued code, atomic single-use code consumption.
- Financial writes: `V2MutationReceipt` records payload digest, user ownership and committed status in the **same transaction** for Money Lent mutations, Salary record creation + allocation mutations, Funds credits/debits/creates, and Allowance creation. Browser retains the same UUID if the same request fails without confirmation.
- Migration `20261107000000_auth_otp_attempt_limit`: additive `VerificationCode.failedAttempts INTEGER NOT NULL DEFAULT 0`; no financial data or existing OTPs are deleted.
- Unit tests: OTP throttling/HMAC and mutation fingerprint ownership. Disposable SQLite integration: cross-user filters, receipt uniqueness/rollback and 5-guess lockout.
- CI and Vercel schema verification must pass before staging Preview can be used.

## Staging migration — REQUIRED before merging or deploying this PR

Use **Turso SQL Console**, selecting **`project-buta-v2-staging`**, never production.
Run statements separately and verify results after each operation. This is a non-destructive migration.

1. Inspect before altering:
```sql
SELECT name FROM pragma_table_info('VerificationCode') WHERE name = 'failedAttempts';
SELECT migration_name FROM "_prisma_migrations"
WHERE migration_name = '20261107000000_auth_otp_attempt_limit';
```
Expected **zero** rows from each on the original staging schema. Stop and investigate if either already exists independently.

2. Apply **once**:
```sql
ALTER TABLE "VerificationCode"
ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0;
```
3. Verify the column:
```sql
SELECT name, type, "notnull", dflt_value
FROM pragma_table_info('VerificationCode')
WHERE name = 'failedAttempts';
```
Expected: `failedAttempts | INTEGER | 1 | 0`.

4. **Only after the column is confirmed** register the exact reviewed migration in Prisma history:
```sql
INSERT INTO "_prisma_migrations"
("id", "checksum", "migration_name", "started_at", "finished_at", "applied_steps_count")
SELECT lower(hex(randomblob(16))),
'2014664c488ceadf89b32fd464f37d4016dba437cc6b884e1f7b88d128b75aec',
'20261107000000_auth_otp_attempt_limit', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 1
WHERE NOT EXISTS (
  SELECT 1 FROM "_prisma_migrations"
  WHERE "migration_name" = '20261107000000_auth_otp_attempt_limit'
);
```
Do not register before applying SQL. Verify:
```sql
SELECT migration_name, finished_at, rolled_back_at
FROM "_prisma_migrations"
WHERE migration_name = '20261107000000_auth_otp_attempt_limit';
```
Expected one row with nonnull `finished_at` and null `rolled_back_at`.

5. Deploy the **same reviewed commit** to Preview, verify health `status=connected, schema=ready`, and confirm no real copied finance rows were modified.

## Backup and rollback gates before Production
- [ ] Capture production record counts by module; compare to a baseline saved **outside the repository** without storing personal finance records in GitHub or chat.
- [ ] Verify an **independent** production Turso backup/snapshot *and perform a restore drill* into a separate recovery database. Staging is an old clone, not a current production backup. Turso supports database branching and time-based restore, depending on the current plan and provider tooling; confirm retention and actual recovery from the provider UI.
- [ ] Record production deployment SHA, health status, and deployment alias before release.
- [ ] Prepare a separate `main` production-release PR that explicitly replaces the staging-only `v2DatabaseConfig`/session/route fences with environment-appropriate production configuration. **Do not merge staging branch to main without this production-cutover review**: current branch intentionally rejects Production.
- [ ] Run any new production migration on a reviewed backup-protected database using a controlled release step; never migrate in the Vercel build.
- [ ] Release during an agreed window; monitor login errors, repeated mutation requests, DB errors and monthly totals without exposing private records.
- [ ] Code rollback: use the previously known-good **Production** Vercel deployment (never a Preview URL), then verify the prior authentication and module routes. Vercel code rollback does **not** restore data.
- [ ] Data rollback (only after confirmed data loss): recover from tested Turso restore/backup into a **separate** database, reconcile writes since the snapshot, then cut over credentials only with explicit approval. Do not indiscriminately restore an old snapshot over newer valid transactions.
- [ ] Leave additive `failedAttempts` column intact on code rollback unless a separately reviewed destructive migration is necessary.

## Tests still needed from the human QA pass
- [ ] OTP: send, wait for cooldown, resend; try wrong codes five times on a disposable account; verify lockout, expired code and one successful use only.
- [ ] Financial retry: intentionally interrupt a *fictional* Money Lent payment, Salary linked-loan allocation, Funds deposit/withdrawal and Allowance expense; retry same action, refresh, assert **one** transaction and exact balance.
- [ ] Multi-user auth: two **disposable** accounts; ensure one cannot load, update or delete the other's IDs from each V2 API route.
- [ ] Backups: perform a real restore drill; preserve previous Production deployment and current production counts.
- [ ] Manual mobile and desktop sign-in + core finance QA from `docs/v2-consolidated-qa-checklist.md`.

**Known limitation:** OTP throttling is per email, not per IP/device; enable additional platform-level/IP rate limiting and abuse monitoring before broad public access. Same-tab retry identifiers are not durable across page reload/browser replacement. Full authenticated browser E2E and a tested provider backup are not substituted by the disposable SQLite integration smoke.
