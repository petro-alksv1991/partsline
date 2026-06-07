-- AlterTable
ALTER TABLE "RepairOrderPart" ADD COLUMN "price" DECIMAL(10, 2);

-- Backfill from linked Product.price
UPDATE "RepairOrderPart" AS rop
SET "price" = p."price"
FROM "Product" AS p
WHERE rop."productId" = p."id";

-- Parts without a linked product (custom entries)
UPDATE "RepairOrderPart"
SET "price" = 0
WHERE "price" IS NULL;

-- AlterTable
ALTER TABLE "RepairOrderPart" ALTER COLUMN "price" SET NOT NULL;
