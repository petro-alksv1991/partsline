-- CreateEnum
CREATE TYPE "KtypeOverrideStatus" AS ENUM ('compatible', 'incompatible');

-- CreateTable
CREATE TABLE "ProductKtypeOverride" (
    "id" SERIAL NOT NULL,
    "productId" INTEGER NOT NULL,
    "kTypeNumber" INTEGER NOT NULL,
    "status" "KtypeOverrideStatus" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductKtypeOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ProductKtypeOverride_productId_kTypeNumber_key" ON "ProductKtypeOverride"("productId", "kTypeNumber");

-- CreateIndex
CREATE INDEX "ProductKtypeOverride_kTypeNumber_idx" ON "ProductKtypeOverride"("kTypeNumber");

-- AddForeignKey
ALTER TABLE "ProductKtypeOverride" ADD CONSTRAINT "ProductKtypeOverride_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
