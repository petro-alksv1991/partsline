-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "FluidType" AS ENUM ('OIL');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "Car" (
    "id" SERIAL NOT NULL,
    "brand" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "engineCode" TEXT,

    CONSTRAINT "Car_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "FluidSpec" (
    "id" SERIAL NOT NULL,
    "carId" INTEGER NOT NULL,
    "fluidType" "FluidType" NOT NULL,
    "specs" JSONB NOT NULL,

    CONSTRAINT "FluidSpec_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Car_brand_model_engineCode_idx" ON "Car"("brand", "model", "engineCode");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FluidSpec_carId_idx" ON "FluidSpec"("carId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "FluidSpec_fluidType_idx" ON "FluidSpec"("fluidType");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "FluidSpec_carId_fluidType_key" ON "FluidSpec"("carId", "fluidType");

-- AddForeignKey
DO $$ BEGIN
    ALTER TABLE "FluidSpec" ADD CONSTRAINT "FluidSpec_carId_fkey"
        FOREIGN KEY ("carId") REFERENCES "Car"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
