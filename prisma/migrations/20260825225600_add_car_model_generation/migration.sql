-- AlterTable
ALTER TABLE "Car" ADD COLUMN "modelGeneration" TEXT;

UPDATE "Car"
SET "modelGeneration" = CASE
  WHEN "generation" IS NULL OR btrim("generation") = '' THEN "model"
  ELSE "model" || ' ' || "generation"
END;

-- DropIndex
DROP INDEX "Car_brand_model_engineCode_year_generation_idx";

-- CreateIndex
CREATE INDEX "Car_brand_idx" ON "Car"("brand");
CREATE INDEX "Car_model_idx" ON "Car"("model");
CREATE INDEX "Car_engineCode_idx" ON "Car"("engineCode");
CREATE INDEX "Car_year_idx" ON "Car"("year");
CREATE INDEX "Car_generation_idx" ON "Car"("generation");
CREATE INDEX "Car_modelGeneration_idx" ON "Car"("modelGeneration");
