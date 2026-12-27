-- CreateTable
CREATE TABLE "Expense" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "principalAmount" REAL,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'active',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "loanId" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Expense_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "Loan" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BankBalance" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "bankName" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "SavingsFund" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "goal" REAL NOT NULL,
    "perMonth" REAL NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "FundHeldAtAccount" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fundId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "rate" TEXT,
    CONSTRAINT "FundHeldAtAccount_fundId_fkey" FOREIGN KEY ("fundId") REFERENCES "SavingsFund" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FundEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fundId" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "amount" REAL NOT NULL,
    "heldAtId" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FundEntry_fundId_fkey" FOREIGN KEY ("fundId") REFERENCES "SavingsFund" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FundEntry_heldAtId_fkey" FOREIGN KEY ("heldAtId") REFERENCES "FundHeldAtAccount" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "FundWithdrawal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "fundId" INTEGER NOT NULL,
    "amount" REAL NOT NULL,
    "heldAtId" INTEGER,
    "note" TEXT,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FundWithdrawal_fundId_fkey" FOREIGN KEY ("fundId") REFERENCES "SavingsFund" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FundWithdrawal_heldAtId_fkey" FOREIGN KEY ("heldAtId") REFERENCES "FundHeldAtAccount" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Expense_loanId_idx" ON "Expense"("loanId");

-- CreateIndex
CREATE INDEX "FundHeldAtAccount_fundId_idx" ON "FundHeldAtAccount"("fundId");

-- CreateIndex
CREATE UNIQUE INDEX "FundHeldAtAccount_fundId_name_key" ON "FundHeldAtAccount"("fundId", "name");

-- CreateIndex
CREATE INDEX "FundEntry_fundId_year_month_idx" ON "FundEntry"("fundId", "year", "month");

-- CreateIndex
CREATE INDEX "FundEntry_heldAtId_idx" ON "FundEntry"("heldAtId");

-- CreateIndex
CREATE INDEX "FundWithdrawal_fundId_idx" ON "FundWithdrawal"("fundId");
