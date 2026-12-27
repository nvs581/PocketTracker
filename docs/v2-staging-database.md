# Project BuTA V2 — isolated staging database

## Configuration and approval (2026-11-02)
- The V2 testing database is **a user-approved copy** of the production database, not an empty database.
- It therefore **may contain personal financial records**. Do not publish its contents, seed over it, or expose it through unauthenticated preview routes.
- `STAGING_DATABASE_URL`, `STAGING_TURSO_AUTH_TOKEN`, and `STAGING_SESSION_SECRET` are scoped to Vercel **Preview** and Git branch `feature/v2-database-integration` only.
- Production `DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `SESSION_SECRET` remain unchanged.
- `src/lib/v2-staging-config.ts` never falls back to production in Preview and blocks Production deployment for this branch.
- The public `/v2-demo` stays fictional browser data only. Never load cloned financial records into it.

## Safe build and schema verification
The cloned database already has Project BuTA tables and migration history. `scripts/ensure-v2-staging-schema.mjs`, called by `npm run build`, now performs **read-only schema verification**. It:
1. Rejects any deployment other than the dedicated Preview branch.
2. Validates the configured staging Turso hostname.
3. Reads only table names, migration names, and selected column names.
4. Requires all existing migrations to have completed successfully.
5. **Does not apply migrations or modify any database records**.

A missing migration is a **blocking error** requiring a separately reviewed migration step. Never auto-migrate a cloned database at build time.

## Staging health route
`GET /api/v2/staging/health` is a read-only connectivity/schema check restricted to the integration preview. It returns no user records, secrets, or database URLs.

## Database integration phases
1. Confirm schema verification and preview build succeed.
2. Add authenticated V2 server queries for the logged-in user only, with strict `userId` ownership checks.
3. Implement module CRUD one by one: Electricity, Salary, Allowance, Funds, Money Lent. Preserve approved mobile layouts and financial calculation rules. Use transactions for multi-table writes.
4. Integrate loading, validation, save failures, session expiry and retry handling with real request lifecycles.
5. Design idempotent offline operations with conflict detection before enabling offline database edits.
6. Run staging-only regression and security checks, and obtain separate approval before any production rollout.

## Safety rules
- Never use the live production URL/token on the integration Preview branch.
- Never copy any staging or production data into mock fixtures, logs, Git, or a public preview.
- Never claim a browser-local save is synced to the database.
- Do not overwrite or reset cloned records without separate, explicit approval.
- Do not deploy this integration branch to Production.
