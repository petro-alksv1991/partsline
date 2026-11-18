-- CreateTable
CREATE TABLE "VehicleVinCache" (
    "vin" TEXT NOT NULL,
    "kTypeNumber" INTEGER NOT NULL,
    "carName" TEXT NOT NULL,
    "mfrName" TEXT NOT NULL,
    "lookups" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "VehicleVinCache_pkey" PRIMARY KEY ("vin")
);

-- CreateTable
CREATE TABLE "TecdocVehicle" (
    "kType" INTEGER NOT NULL,
    "details" JSONB,
    "detailsAt" TIMESTAMP(3),
    "oemNumbers" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "oemAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TecdocVehicle_pkey" PRIMARY KEY ("kType")
);

-- CreateIndex
CREATE INDEX "VehicleVinCache_kTypeNumber_idx" ON "VehicleVinCache"("kTypeNumber");

-- CreateIndex
CREATE INDEX "VehicleVinCache_createdAt_idx" ON "VehicleVinCache"("createdAt");

-- Перенос уже зібраних OEM-наборів авто з TecdocLinkedSetCache
INSERT INTO "TecdocVehicle" ("kType", "oemNumbers", "oemAt", "updatedAt")
SELECT DISTINCT ON ("kType")
    "kType",
    ARRAY(SELECT jsonb_array_elements_text("payload"->'numbers')),
    "createdAt",
    CURRENT_TIMESTAMP
FROM "TecdocLinkedSetCache"
WHERE "cacheKey" LIKE 'vehicle-oem-p|%'
  AND jsonb_typeof("payload"->'numbers') = 'array'
ORDER BY "kType", "createdAt" DESC;

DELETE FROM "TecdocLinkedSetCache" WHERE "cacheKey" LIKE 'vehicle-oem-p|%';
