-- CreateTable
CREATE TABLE "SchemeCar" (
    "id" SERIAL NOT NULL,
    "brand" TEXT NOT NULL,
    "mfrId" INTEGER NOT NULL,
    "model" TEXT NOT NULL,
    "modelSeriesId" INTEGER NOT NULL,
    "year" DATE NOT NULL,
    "engineCode" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchemeCar_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SchemeCar_brand_idx" ON "SchemeCar"("brand");

-- CreateIndex
CREATE INDEX "SchemeCar_model_idx" ON "SchemeCar"("model");

-- CreateIndex
CREATE INDEX "SchemeCar_engineCode_idx" ON "SchemeCar"("engineCode");

-- CreateIndex
CREATE INDEX "SchemeCar_mfrId_modelSeriesId_idx" ON "SchemeCar"("mfrId", "modelSeriesId");
