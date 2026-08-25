-- DropIndex
DROP INDEX "Car_brand_model_engineCode_idx";

-- AlterTable
ALTER TABLE "Car" ADD COLUMN     "generation" TEXT,
ADD COLUMN     "year" TEXT;

-- AlterTable
ALTER TABLE "FluidSpec" DROP COLUMN "specs",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "viscosities" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "volumeFrom" TEXT,
ADD COLUMN     "volumeTo" TEXT;

-- CreateIndex
CREATE INDEX "Car_brand_model_engineCode_year_generation_idx" ON "Car"("brand", "model", "engineCode", "year", "generation");

-- CreateIndex
CREATE INDEX "FluidSpec_viscosities_idx" ON "FluidSpec" USING GIN ("viscosities");
