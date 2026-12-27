-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_BillingPeriod" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "propertyId" INTEGER NOT NULL,
    "month" DATETIME NOT NULL,
    "totalBillCentavos" INTEGER NOT NULL,
    "totalKwh" REAL NOT NULL,
    "paymentMethod" TEXT,
    "onlineProvider" TEXT,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BillingPeriod_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_BillingPeriod" ("createdAt", "id", "month", "notes", "onlineProvider", "paymentMethod", "propertyId", "totalBillCentavos", "totalKwh") SELECT "createdAt", "id", "month", "notes", "onlineProvider", "paymentMethod", "propertyId", "totalBillCentavos", "totalKwh" FROM "BillingPeriod";
DROP TABLE "BillingPeriod";
ALTER TABLE "new_BillingPeriod" RENAME TO "BillingPeriod";
CREATE INDEX "BillingPeriod_propertyId_idx" ON "BillingPeriod"("propertyId");
CREATE UNIQUE INDEX "BillingPeriod_propertyId_month_key" ON "BillingPeriod"("propertyId", "month");
CREATE TABLE "new_Property" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "userId" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "strategy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Property_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Property" ("createdAt", "id", "name", "strategy", "userId") SELECT "createdAt", "id", "name", "strategy", "userId" FROM "Property";
DROP TABLE "Property";
ALTER TABLE "new_Property" RENAME TO "Property";
CREATE INDEX "Property_userId_idx" ON "Property"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
