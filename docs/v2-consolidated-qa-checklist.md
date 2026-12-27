# Project BuTA V2 — consolidated staging QA (original core parity + login)

**Testing target:** `feature/v2-database-integration` Vercel Preview only.  
**Protected:** production branch `main`, production database, existing copied personal records.  
**Do not use real financial information for new QA entries.** Use clearly labeled fictional records. Do not use destructive actions on imported original records.

Mark each checkbox after testing. Report failures with module, action, expected result, actual result, and screenshot (without private finance data).

## A. Money Lent — original corrections and consolidation
- [ ] Create two **fictional To Others** loans with positive principal, optional middleman, issue date, and interest rate; due date is one month after issue.
- [ ] Create fictional **To Self** loan; change it to To Others and back; filters, amounts, and type survive refresh.
- [ ] Record a principal repayment; remaining principal decreases by exactly the payment, and next due advances correctly.
- [ ] Record interest-only; remaining principal stays unchanged. Delete that interest transaction; interest-collected total decreases, principal unchanged.
- [ ] Add principal; total principal and remaining balance increase. Remove the new advance before other repayments and verify both revert.
- [ ] Delete a principal repayment; loan balance increases by precisely that amount and due date recalculates.
- [ ] Attempt to remove an advance that has already been repaid: should be blocked, not create negative principal.
- [ ] With From Balance enabled, the linked Funds expense tracks remaining principal; bank balances are never automatically debited.
- [ ] Consolidate two active same-type fictional loans; amounts sum correctly, source loans are archived and grouped transaction history appears without internal marker.
- [ ] Mixed type consolidation is rejected.
- [ ] Unconsolidate before new payments; original loans, histories, and Funds links restore without double-counting.
- [ ] After recording a new payment to a consolidated loan, undo is blocked until new payments are removed.
- [ ] A Salary-linked loan payment cannot be directly deleted; remove its Salary allocation instead, and verify the loan reversal.
- [ ] Loan Archive / Bin / Restore / Delete with fictional records only; confirmation required.
- [ ] Repeat transaction and consolidation checks on mobile; refresh and re-login preserve results.

## B. Electricity — complete receipts and safe corrections
- [ ] Create fictional **main-meter residual** property with at least two tenants and starting readings.
- [ ] Create fictional **shared-loss proportional** property and positive tenant readings.
- [ ] Add a billing period using Physical method; method displays and persists after refresh.
- [ ] Add a billing period using Online / GCash; provider displays and persists.
- [ ] Change tenant payment status Unpaid → Partial → Paid; reload confirms status.
- [ ] Edit a saved receipt total and total kWh; new final tenant amounts add up to provider receipt **exactly to the centavo**.
- [ ] Correct a period after a tenant is marked Paid; payment status and cumulative readings stay unchanged.
- [ ] Reject a correction whose receipt kWh is less than already metered kWh.
- [ ] Correct a tenant starting reading; saved historical bill amounts do not change; an impossible baseline above the first saved reading is rejected.
- [ ] Reject duplicate billing month, negative readings, and malformed totals.
- [ ] Archive, restore, bin and permanently delete only fictional billing periods.
- [ ] View detailed tenant breakdown on narrow mobile layout without hidden controls.

## C. Electricity — XLSX backup
- [ ] Export XLSX, open locally, and confirm columns: property, strategy, month, tenant, cumulative reading, usage, loss share, tenant bill, payment status, period bill, kWh, payment method.
- [ ] Import workflow previews row/property counts without writing data; confirmation is separate.
- [ ] Existing property-name collision is rejected without changing original data.
- [ ] Empty, malformed, wrong-format, and too-large files are rejected.
- [ ] Full import and export roundtrip of **fictional-only data** is verified in disposable staging/test fixtures, not by importing a renamed copy of real records.
- [ ] Import warnings, if present, are visible; partial import must not be reported as success.

## D. Salary — original full Budget Tracker
- [ ] Existing legacy income sources **all display**, including sources with multiple splits and custom categories.
- [ ] Rename a fictional source and verify persistence after refresh.
- [ ] Add two income splits for one source; edit an amount and label, then remove one; total income updates.
- [ ] Add custom percentage category and fixed-peso category with labels and cutoff count.
- [ ] Edit category name, percent/fixed mode, amount, and cutoff count, then remove a fictional category.
- [ ] Existing legacy categories remain unchanged unless explicitly edited; source deletion requires confirmation.
- [ ] New quick three-way Savings / Bills / Allowance planner still works and totals match.
- [ ] Recurring Freelance, Bills and Savings Goals apply to new Salary; categories show under correct filter tabs, not only All.
- [ ] Salary linked own-loan payment and allocation removal affect Money Lent and Funds correctly.
- [ ] Government Contributions, Freelancer Tax, filed-year persistence and Budget Tracker tabs remain available.
- [ ] Salary archive/bin/restore and allowance pool linkage work after refresh/re-login.

## E. Funds, Allowance, Overview — cross-module regression
- [ ] Bank balance edit history records before/after amount and name for a fictional bank; does not mutate salary or loans.
- [ ] Savings fund deposit/withdrawal, held-at accounts/rates and progress are correct after reload.
- [ ] Loan-linked Funds expenses update only with principal changes (not interest).
- [ ] Allowance monthly budget derives from active Salary Allowance allocations.
- [ ] Over-budget Allowance spending requires an explicit funding explanation.
- [ ] Archive or bin Salary record; inactive salary no longer funds active Allowance month.
- [ ] Overview 3M/6M/12M cash flow and four summary cards use actual staging data, avoid loan principal and transfer double-counting.

## F. Redesigned login and security
- [ ] Login uses the approved V2 visual style at desktop and mobile widths.
- [ ] Enter valid email; verification step displays that email.
- [ ] Valid code signs in and returns to `/v2/staging`.
- [ ] Wrong code and expired code show an accessible error and do not sign in.
- [ ] 'Use a different email' clears the code and returns to the email step.
- [ ] Logout clears the session; protected staging routes require login again.
- [ ] Tab navigation, focus states, screen readers and mobile on-screen keyboard work.
- [ ] No session tokens, verification codes, or database credentials appear in page content or logs.
- [ ] Unauthorized user cannot read/change another user's records (developer integration test with disposable accounts).

## G. Security and retry hardening (after staging migration and redeployment)
- [ ] Send three login codes for a disposable email with at least 60 seconds between them; a fourth request within 15 minutes is blocked.
- [ ] Immediately requesting another code within 60 seconds displays the cooldown error.
- [ ] Five incorrect six-digit codes lock the current code, and an expired code never signs in.
- [ ] A correct code creates one session; attempting reuse is rejected.
- [ ] Save a fictional Money Lent payment twice with the **same request identifier** after an interrupted response; only one payment exists.
- [ ] Repeat the identical retry test for Salary-linked loan allocation, Funds deposit/withdrawal, and Allowance expense.
- [ ] Confirm manual second independent payment (new identifier) still creates a distinct valid transaction.
- [ ] With two disposable accounts, verify cross-user records cannot be read, updated, or deleted by ID.
- [ ] Confirm personal records remain intact across migration/deployment and no credentials or financial payloads appear in logs.

## H. Release gate — no automatic production changes
- [ ] GitHub tests, lint, and Next build pass at exact deployment commit.
- [ ] Preview is READY; health returns `connected` and `schema: ready`.
- [ ] Staging database has expected migration history and unchanged copied real records.
- [ ] No unsupported offline/background writes or duplicate financial transactions after retries.
- [ ] Backup/snapshot and rollback are verified before any production rollout.
- [ ] All user QA checkboxes pass or documented exclusions are explicitly approved.
- [ ] Separate approval is obtained **before** merging to `main` or deploying Production.
