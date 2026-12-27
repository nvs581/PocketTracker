-- Additive, backwards-compatible. No existing login codes or financial rows are removed.
ALTER TABLE "VerificationCode"
ADD COLUMN "failedAttempts" INTEGER NOT NULL DEFAULT 0;
