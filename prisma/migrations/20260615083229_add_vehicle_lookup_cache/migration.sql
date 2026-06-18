-- CreateTable
CREATE TABLE "VehicleLookupCache" (
    "id" SERIAL NOT NULL,
    "plate" TEXT NOT NULL,
    "kTypeNumber" INTEGER NOT NULL,
    "carName" TEXT NOT NULL,
    "mfrName" TEXT NOT NULL,
    "vin" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleLookupCache_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VehicleLookupCache_plate_key" ON "VehicleLookupCache"("plate");

-- CreateIndex
CREATE INDEX "VehicleLookupCache_plate_idx" ON "VehicleLookupCache"("plate");

-- CreateIndex
CREATE INDEX "VehicleLookupCache_createdAt_idx" ON "VehicleLookupCache"("createdAt");
