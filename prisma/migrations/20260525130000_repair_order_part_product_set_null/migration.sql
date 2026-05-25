-- DropForeignKey
ALTER TABLE "RepairOrderPart" DROP CONSTRAINT "RepairOrderPart_productId_fkey";

-- AlterTable
ALTER TABLE "RepairOrderPart" ALTER COLUMN "productId" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "RepairOrderPart" ADD CONSTRAINT "RepairOrderPart_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;
