-- Additive loan repayment scheduling. Existing loans remain monthly, with no backfill or data changes.
ALTER TABLE "Loan" ADD COLUMN "paymentFrequency" TEXT NOT NULL DEFAULT 'monthly';
ALTER TABLE "Loan" ADD COLUMN "interestScheduleStart" DATETIME;
