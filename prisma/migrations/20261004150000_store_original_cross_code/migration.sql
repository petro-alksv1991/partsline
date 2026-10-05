-- Keep each cross reference as the original "BRAND: code" text the product
-- page parses, and index that text for the same contains-search as before.

ALTER TABLE "ProductCrossCode" ADD COLUMN "crossCode" TEXT;

UPDATE "ProductCrossCode"
SET "crossCode" = CASE
  WHEN brand <> '' AND code <> '' THEN brand || ': ' || code
  WHEN code <> '' THEN code
  ELSE brand
END;

ALTER TABLE "ProductCrossCode" ALTER COLUMN "crossCode" SET NOT NULL;

ALTER TABLE "ProductCrossCode" DROP COLUMN "brand";
ALTER TABLE "ProductCrossCode" DROP COLUMN "code";

CREATE INDEX "ProductCrossCode_crossCode_trgm_idx"
  ON "ProductCrossCode" USING GIN ("crossCode" gin_trgm_ops);
