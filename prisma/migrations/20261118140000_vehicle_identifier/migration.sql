-- CreateEnum
CREATE TYPE "VehicleIdentifierType" AS ENUM ('PLATE', 'VIN');

-- CreateTable
CREATE TABLE "VehicleIdentifier" (
    "type" "VehicleIdentifierType" NOT NULL,
    "value" TEXT NOT NULL,
    "kTypeNumber" INTEGER NOT NULL,
    "carName" TEXT NOT NULL,
    "mfrName" TEXT NOT NULL,
    "vin" TEXT,
    "lookups" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleIdentifier_pkey" PRIMARY KEY ("type","value")
);

-- CreateIndex
CREATE INDEX "VehicleIdentifier_kTypeNumber_idx" ON "VehicleIdentifier"("kTypeNumber");

-- Перенос даних
INSERT INTO "VehicleIdentifier" ("type", "value", "kTypeNumber", "carName", "mfrName", "vin", "lookups", "createdAt")
SELECT 'PLATE', "plate", "kTypeNumber", "carName", "mfrName", "vin", "lookups", "createdAt"
FROM "VehicleLookupCache";

INSERT INTO "VehicleIdentifier" ("type", "value", "kTypeNumber", "carName", "mfrName", "vin", "lookups", "createdAt")
SELECT 'VIN', "vin", "kTypeNumber", "carName", "mfrName", NULL, "lookups", "createdAt"
FROM "VehicleVinCache";

-- DropTable
DROP TABLE "VehicleLookupCache";

-- DropTable
DROP TABLE "VehicleVinCache";
