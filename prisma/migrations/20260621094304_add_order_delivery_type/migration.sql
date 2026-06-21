-- CreateEnum
CREATE TYPE "DeliveryType" AS ENUM ('PICKUP', 'HOME');

-- DropIndex
DROP INDEX "Product_code_trgm_idx";

-- DropIndex
DROP INDEX "Product_crossCode_trgm_idx";

-- DropIndex
DROP INDEX "Product_sku_trgm_idx";

-- DropIndex
DROP INDEX "Product_title_trgm_idx";

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "deliveryType" "DeliveryType" NOT NULL DEFAULT 'HOME';
