-- Optional per-item salary split. Existing defaults retain full-amount behavior.
-- Additive: no existing recurring amounts, salary records or allocations are changed.
ALTER TABLE "SubscriptionDefault"
ADD COLUMN "splitForSemiMonthly" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "SavingsGoal"
ADD COLUMN "splitForSemiMonthly" BOOLEAN NOT NULL DEFAULT false;
