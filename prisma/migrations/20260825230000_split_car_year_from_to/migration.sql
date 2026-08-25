-- DropIndex
DROP INDEX "Car_year_idx";

-- AlterTable
ALTER TABLE "Car" DROP COLUMN "year",
ADD COLUMN     "yearFrom" TEXT,
ADD COLUMN     "yearTo" TEXT;

-- AlterTable
ALTER TABLE "FluidSpec" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- CreateIndex
CREATE INDEX "Car_yearFrom_idx" ON "Car"("yearFrom");

-- CreateIndex
CREATE INDEX "Car_yearTo_idx" ON "Car"("yearTo");
