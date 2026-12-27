-- Additive V2 schema preparation. DO NOT run against production.
-- All existing financial rows and original monetary columns remain unchanged.
ALTER TABLE "SalaryRecord" ADD COLUMN "sssCentavos" INTEGER;
ALTER TABLE "SalaryRecord" ADD COLUMN "philhealthCentavos" INTEGER;
ALTER TABLE "SalaryRecord" ADD COLUMN "pagibigCentavos" INTEGER;
ALTER TABLE "SalaryRecord" ADD COLUMN "taxCentavos" INTEGER;

CREATE TABLE "BankBalanceEdit" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "bankBalanceId" INTEGER NOT NULL,
  "previousName" TEXT NOT NULL,
  "previousAmountCentavos" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "amountCentavos" INTEGER NOT NULL,
  "editedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankBalanceEdit_bankBalanceId_fkey"
    FOREIGN KEY ("bankBalanceId") REFERENCES "BankBalance" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "BankBalanceEdit_bankBalanceId_editedAt_idx"
  ON "BankBalanceEdit"("bankBalanceId", "editedAt");

CREATE TABLE "SalaryFiledYear" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "userId" INTEGER NOT NULL,
  "year" INTEGER NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SalaryFiledYear_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SalaryFiledYear_userId_year_key" ON "SalaryFiledYear"("userId", "year");

CREATE TABLE "V2MutationReceipt" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "response" TEXT NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "V2MutationReceipt_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "V2MutationReceipt_userId_createdAt_idx"
  ON "V2MutationReceipt"("userId", "createdAt");

-- V2 Salary recurring configuration is scoped to the signed-in user rather
-- than the legacy global Setting table. Only a single-user clone can safely
-- inherit its legacy configuration, avoiding cross-account defaults.
CREATE TABLE "SalaryRecurringConfig" (
  "userId" INTEGER NOT NULL PRIMARY KEY,
  "freelanceSalaryType" TEXT NOT NULL DEFAULT 'both',
  "billsSalaryType" TEXT NOT NULL DEFAULT 'both',
  "savingsSalaryType" TEXT NOT NULL DEFAULT 'both',
  "freelanceSss" REAL NOT NULL DEFAULT 0,
  "freelancePhilhealth" REAL NOT NULL DEFAULT 0,
  "freelancePagibig" REAL NOT NULL DEFAULT 0,
  "freelanceTaxType" TEXT NOT NULL DEFAULT '8_percent',
  "freelanceTaxAmount" REAL NOT NULL DEFAULT 0,
  "freelanceTaxDeclaredSalary" REAL NOT NULL DEFAULT 0,
  "freelancePaymentMethod" TEXT NOT NULL DEFAULT 'Physical',
  CONSTRAINT "SalaryRecurringConfig_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "SalaryRecurringConfig" (
  "userId", "freelanceSalaryType", "billsSalaryType", "savingsSalaryType",
  "freelanceSss", "freelancePhilhealth", "freelancePagibig",
  "freelanceTaxType", "freelanceTaxAmount",
  "freelanceTaxDeclaredSalary", "freelancePaymentMethod"
)
SELECT
  u."id",
  COALESCE((SELECT "value" FROM "Setting" WHERE "key"='freelance_salary_type'), 'both'),
  COALESCE((SELECT "value" FROM "Setting" WHERE "key"='bills_salary_type'), 'both'),
  COALESCE((SELECT "value" FROM "Setting" WHERE "key"='savings_salary_type'), 'both'),
  COALESCE(CAST((SELECT "value" FROM "Setting" WHERE "key"='freelance_sss') AS REAL), 0),
  COALESCE(CAST((SELECT "value" FROM "Setting" WHERE "key"='freelance_philhealth') AS REAL), 0),
  COALESCE(CAST((SELECT "value" FROM "Setting" WHERE "key"='freelance_pagibig') AS REAL), 0),
  COALESCE((SELECT "value" FROM "Setting" WHERE "key"='freelance_tax_type'), '8_percent'),
  COALESCE(CAST((SELECT "value" FROM "Setting" WHERE "key"='freelance_tax_amount') AS REAL), 0),
  COALESCE(CAST((SELECT "value" FROM "Setting" WHERE "key"='freelance_tax_declared_salary') AS REAL), 0),
  COALESCE((SELECT "value" FROM "Setting" WHERE "key"='freelance_payment_method'), 'Physical')
FROM "User" u
WHERE (SELECT COUNT(*) FROM "User") = 1;
