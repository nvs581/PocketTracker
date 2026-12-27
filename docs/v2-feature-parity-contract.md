# Project BuTA V2 — approved feature-parity contract

## Source of truth

- **UI and interactions**: approved `feature/v2-redesign` at commit `b8f4aded4672b95ca4707c9716f67efb1108ff75`, route `/v2-demo`.
- **Existing financial behavior**: original application's authenticated queries/actions and Prisma models, where these provide meaningful behavior not exercised by the fictional demo.
- **Deployment target**: `feature/v2-database-integration` on Vercel Preview, reading/writing **only** the existing copied staging Turso database.
- **No production changes** without separate explicit approval.
- No module or control may be hidden, silently downgraded to browser-only state, or declared optional merely because the schema lacks a field. Required schema changes are planned, tested, reviewed and applied to staging.
- Permanent deletion is a legitimate feature and needs an explicit user confirmation and record ownership check. **Permission to build the feature is not permission to delete the copied finance records during testing.** Test deletes must use fictional test records only.
- `/v2-demo` remains fictional and must not write to staging.
- Tests and Vercel READY are necessary but not sufficient: verify each user workflow in the authenticated staging browser and desktop/mobile parity.

## User-confirmed rules

1. **Money Lent**: New Loan fields remain borrower, type, principal, monthly interest rate, optional middleman, issue date and From Balance checkbox. **No scheduling-frequency picker, installment amount, or manual due date.** Immediately show a next payment date **one calendar month after the issue date**, e.g. Nov 1 to Dec 1. Existing app monthly follow-up behavior should be preserved after actual recorded payments; interest-only payments do not reduce principal; additional principal does not count as payment. Store transactions only when explicitly submitted.
2. **From Balance**: link the loan to a Funds expense; track principal/remaining balance/status together; do not debit bank balances and do not count interest toward the Funds expense.
3. **Salary linked own-loan allocation**: user explicitly selects a loan to record principal repayment, and removing the allocation reverses that payment. Other salary allocations must never automatically reduce a loan.
4. **Allowance**: derive monthly budget from active Salary Allowance allocations; over-budget purchases require a source explanation. Archived/trashed Salary records no longer fund active months.
5. **Overview**: preserve the approved four cards, the 3M/6M/12M **cash-flow chart**, savings-goal progress, recent activity, five shortcuts and responsive shell. Actual Salary income and Funds/Allowance spending power the chart. **Loan principal repayments/advances are excluded** from ordinary income and expenses. Avoid double-counting transfers; track loan activity separately.
6. **Funds**: distinguish deposited-to-goal progress from net holdings after withdrawals; preserve bank balances, edit history, savings ledger, held-at rates, deposit/withdrawal management, archive/bin/restore/deletion and loan links.
7. **Electricity**: preserve both main-meter residual and shared-loss calculations, integer-centavo receipt reconciliation, cumulative readings, property/tenant editing, billing archive/bin/restore/permanent deletion and payment status controls. Do not mutate historical bill amounts when renaming a tenant.
8. **Salary**: preserve active/archive/bin, allocation categories, recurring defaults, payslip deductions, Government Contributions, Freelancer Tax, and Budget Tracker sections, as well as owner-scoped data persistence and linked loan semantics.

## Implementation checkpoints

| Item | Current branch implementation | Validation still required |
| --- | --- | --- |
| Unified approved V2 shell | Present | Desktop/mobile visual comparison |
| Overview structure and cash-flow data | Reconnected to real staging records | Validate monthly totals, financial classifications and date boundaries |
| Money Lent next date and From Balance | Reconnected; date regression tests added | End-to-end create, payment, advance, archive/bin/restore/delete, Funds linkage |
| Allowance create and confirmed deletion | Reconnected | Cross-module salary changes and actual browser persistence |
| Funds create/modify/deposit/withdraw and deletion controls | Reconnected | Owner isolation, overdraft protection, bank edit-history migration |
| Electricity property/bills/payment and Bin deletion | Reconnected | Historical reading continuity, tenant changes, reconciliation |
| Salary record and linked loan allocation | Reconnected in transactions | Overpayment and reversal tests; existing copied record compatibility |
| Salary recurring defaults | Reuses existing subscriptions and savings goals | Ensure all user-specific default rules map correctly and no double allocations |
| Salary payslip deduction fields | **Blocked: schema fields missing** | Add nullable centavo columns and staging migration |
| Salary Tools: contributions/tax/budget | **Not staging-connected** | Add user-specific filing records, budget source mapping and full V2 UI |
| Funds bank balance edit history | **Blocked: history model missing** | Add bank edit-history model and staging migration |
| Idempotency, versions, offline queue | **Not complete** | Safe retry/concurrency/reconnect tests |
| Automated staging API integration / authenticated E2E tests | **Not complete** | Create disposable DB fixtures, permissions, workflow and visual tests |
| Full parity acceptance and production release | **Not approved** | User acceptance after all test gates |

## Safe migration requirements

- Existing V2 staging Turso database remains the only hosted integration database.
- A disposable local/temporary database can be used for tests.
- Never run `scripts/apply-schema-to-remote.mjs` on a remote target: it accepts generic `DATABASE_URL` without a staging-only fence.
- Before migration, require reviewed **additive** SQL, an independently verifiable staging hostname, recoverable backup/snapshot, migration history inspection, post-migration verification and a rollback plan.
- Never migrate automatically during `prebuild` or against the production database.
- Existing amount fields and IDs remain unchanged. For new salary deduction fields use nullable integer centavos to distinguish missing historical values from explicitly entered zero.

## Completion conditions

- Every V2 action, field, dialog, filter, section, chart and responsive navigation control is present.
- Every persistent feature survives refresh/re-login and is correctly scoped to the authenticated user.
- Financial calculations and cross-module relationships have automated regression tests and authenticated runtime verification.
- Real copied staging finance records remain intact unless the user explicitly edits a specific record.
- Never report full implementation complete while any checkpoint is unverified or schema-dependent features remain unavailable.
