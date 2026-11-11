-- CreateTable
CREATE TABLE "VehicleSearchQuota" (
    "id" SERIAL NOT NULL,
    "key" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "VehicleSearchQuota_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VehicleSearchQuota_key_day_key" ON "VehicleSearchQuota"("key", "day");

-- CreateIndex
CREATE INDEX "VehicleSearchQuota_day_idx" ON "VehicleSearchQuota"("day");
