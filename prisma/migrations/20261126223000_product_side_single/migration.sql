-- AlterTable
ALTER TABLE "Product" ADD COLUMN "side" "ProductSide";

UPDATE "Product"
SET "side" = "sides"[1]
WHERE cardinality("sides") > 0;

ALTER TABLE "Product" DROP COLUMN "sides";
