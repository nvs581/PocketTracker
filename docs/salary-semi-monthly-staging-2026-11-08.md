# PH Employer semi-monthly recurring defaults — staging verification

**Environment: staging Preview only. Do not run this migration in Production.**

The live V2 release remains unchanged until the owner reviews the staging behavior.
The new per-item `splitForSemiMonthly` setting defaults to false in both recurring-default tables.
Each selected item stores its original monthly amount; for PH Employer semi-monthly salary
records the first half receives floor(amount in centavos / 2), and the second half
receives the remaining centavo(s). Monthly payroll and freelance remain full amount.
Any allocation exceeding remaining salary continues to be skipped.

## Staging migration

Run on the **separate staging Turso DB** only, in this order, after confirming
that both new columns do not already exist:

```sql
SELECT name FROM pragma_table_info('SubscriptionDefault') WHERE name = 'splitForSemiMonthly';
SELECT name FROM pragma_table_info('SavingsGoal') WHERE name = 'splitForSemiMonthly';
```

Both queries should return no rows before migration. Run the two ALTER statements
from `prisma/migrations/20261108000000_salary_semi_monthly_recurring_defaults/migration.sql`
individually in the staging SQL Console, then verify both columns are
BOOLEAN, notnull = 1, default false/0, and that existing defaults remain unchanged.
Register the migration only after the columns and data checks pass, with the exact
SHA256 of the committed migration SQL file.

## Test checklist

1. Create/edit a PH Employer-specific bill or savings goal. Enable the split checkbox
   on one item only, and keep the monthly amount (e.g. PHP 20,000) unchanged.
2. With two PH Employer semi-monthly salary records for the same salary month,
   verify PHP 10,000 is applied to the first half and PHP 10,000 to the second half.
   Use a receipt date in the following month for one record.
3. Keep another default unsplit and verify the previous full-amount rule persists.
4. Test one-centavo rounding; second half receives the remainder.
5. Verify an item larger than remaining net pay is skipped, not partially allocated.
6. Confirm monthly PH Employer and freelance salaries use the full amount.
7. Edit an existing recurring item, toggle splitting on/off, reload and verify it
   persists; existing Salary allocations stay exactly as saved.
8. Confirm the user does not see staging data in Production and existing Production
   records were not modified.

**Rollback:** Revert the feature code on staging if necessary. Do not drop the added
columns automatically; the two additive columns are safe for old code.
