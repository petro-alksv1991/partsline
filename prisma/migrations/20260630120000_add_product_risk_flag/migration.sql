-- CreateTable
CREATE TABLE "ProductRiskFlag" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "ratio" DOUBLE PRECISION NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductRiskFlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductRiskFlag_productId_key" ON "ProductRiskFlag"("productId");

-- CreateIndex
CREATE INDEX "ProductRiskFlag_productId_idx" ON "ProductRiskFlag"("productId");

-- AddForeignKey
ALTER TABLE "ProductRiskFlag" ADD CONSTRAINT "ProductRiskFlag_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
