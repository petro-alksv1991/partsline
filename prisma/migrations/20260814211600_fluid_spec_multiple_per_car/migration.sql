-- Одне авто може мати кілька записів одного типу рідини (різні варіанти від виробника).
DROP INDEX IF EXISTS "FluidSpec_carId_fluidType_key";

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FluidSpec_carId_idx" ON "FluidSpec"("carId");
CREATE INDEX IF NOT EXISTS "FluidSpec_fluidType_idx" ON "FluidSpec"("fluidType");
