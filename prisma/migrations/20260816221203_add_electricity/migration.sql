-- CreateTable
CREATE TABLE "Property" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "strategy" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Property_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Tenant" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "propertyId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "isMainMeterHolder" BOOLEAN NOT NULL DEFAULT false,
    "startingReading" REAL,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Tenant_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "BillingPeriod" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "propertyId" INTEGER NOT NULL,
    "month" DATETIME NOT NULL,
    "totalBillCentavos" INTEGER NOT NULL,
    "totalKwh" REAL NOT NULL,
    "paymentMethod" TEXT,
    "onlineProvider" TEXT,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BillingPeriod_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "MeterReading" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "billingPeriodId" INTEGER NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "cumulativeKwh" REAL NOT NULL,
    CONSTRAINT "MeterReading_billingPeriodId_fkey" FOREIGN KEY ("billingPeriodId") REFERENCES "BillingPeriod" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MeterReading_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "TenantBillLine" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "billingPeriodId" INTEGER NOT NULL,
    "tenantId" INTEGER NOT NULL,
    "kwhUsed" REAL NOT NULL,
    "lossShareKwh" REAL NOT NULL DEFAULT 0,
    "finalBillCentavos" INTEGER NOT NULL,
    "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
    CONSTRAINT "TenantBillLine_billingPeriodId_fkey" FOREIGN KEY ("billingPeriodId") REFERENCES "BillingPeriod" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "TenantBillLine_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Property_userId_idx" ON "Property"("userId");

-- CreateIndex
CREATE INDEX "Tenant_propertyId_idx" ON "Tenant"("propertyId");

-- CreateIndex
CREATE INDEX "BillingPeriod_propertyId_idx" ON "BillingPeriod"("propertyId");

-- CreateIndex
CREATE UNIQUE INDEX "BillingPeriod_propertyId_month_key" ON "BillingPeriod"("propertyId", "month");

-- CreateIndex
CREATE INDEX "MeterReading_tenantId_idx" ON "MeterReading"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "MeterReading_billingPeriodId_tenantId_key" ON "MeterReading"("billingPeriodId", "tenantId");

-- CreateIndex
CREATE INDEX "TenantBillLine_tenantId_idx" ON "TenantBillLine"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantBillLine_billingPeriodId_tenantId_key" ON "TenantBillLine"("billingPeriodId", "tenantId");
