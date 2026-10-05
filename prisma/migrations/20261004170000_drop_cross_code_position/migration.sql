DROP INDEX "ProductCrossCode_productId_position_idx";

ALTER TABLE "ProductCrossCode" DROP COLUMN "position";

CREATE INDEX "ProductCrossCode_productId_idx" ON "ProductCrossCode" ("productId");
