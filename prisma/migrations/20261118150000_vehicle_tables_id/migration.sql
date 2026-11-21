-- AlterTable
ALTER TABLE "VehicleIdentifier" DROP CONSTRAINT "VehicleIdentifier_pkey",
ADD COLUMN "id" SERIAL NOT NULL,
ADD CONSTRAINT "VehicleIdentifier_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE UNIQUE INDEX "VehicleIdentifier_type_value_key" ON "VehicleIdentifier"("type", "value");

-- AlterTable
ALTER TABLE "TecdocVehicle" DROP CONSTRAINT "TecdocVehicle_pkey",
ADD COLUMN "id" SERIAL NOT NULL,
ADD CONSTRAINT "TecdocVehicle_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE UNIQUE INDEX "TecdocVehicle_kType_key" ON "TecdocVehicle"("kType");
