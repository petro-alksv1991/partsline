-- Move Product.crossCode (one long text blob per product) into one row
-- per reference, so search and OEM matching use short indexed values.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE "ProductCrossCode" (
  "id"         SERIAL PRIMARY KEY,
  "productId"  INTEGER NOT NULL,
  "position"   INTEGER NOT NULL DEFAULT 0,
  "brand"      TEXT    NOT NULL DEFAULT '',
  "code"       TEXT    NOT NULL DEFAULT '',
  "codeNorm"   TEXT    NOT NULL DEFAULT '',
  "normalized" TEXT    NOT NULL DEFAULT '',
  CONSTRAINT "ProductCrossCode_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE
);

INSERT INTO "ProductCrossCode" ("productId", "position", "brand", "code", "codeNorm", "normalized")
SELECT
  p.id,
  (row_number() OVER (PARTITION BY p.id ORDER BY s.ord))::int - 1,
  s.brand,
  s.code,
  regexp_replace(upper(s.code), '[^A-Z0-9]', '', 'g'),
  regexp_replace(upper(s.brand || s.code), '[^A-Z0-9]', '', 'g')
FROM "Product" p
CROSS JOIN LATERAL (
  SELECT
    ord,
    CASE
      WHEN position(':' IN part) > 0 THEN regexp_replace(split_part(part, ':', 1), '^[[:space:]]+|[[:space:]]+$', '', 'g')
      ELSE ''
    END AS brand,
    CASE
      WHEN position(':' IN part) > 0 THEN regexp_replace(substr(part, position(':' IN part) + 1), '^[[:space:]]+|[[:space:]]+$', '', 'g')
      ELSE regexp_replace(part, '^[[:space:]]+|[[:space:]]+$', '', 'g')
    END AS code
  FROM regexp_split_to_table(coalesce(p."crossCode", ''), E'[,;\n\r]+') WITH ORDINALITY AS t(part, ord)
  WHERE btrim(part) <> ''
) s
WHERE s.brand <> '' OR s.code <> '';

CREATE INDEX "ProductCrossCode_productId_position_idx"
  ON "ProductCrossCode" ("productId", "position");

CREATE INDEX "ProductCrossCode_codeNorm_idx"
  ON "ProductCrossCode" ("codeNorm");

CREATE INDEX "ProductCrossCode_normalized_trgm_idx"
  ON "ProductCrossCode" USING GIN ("normalized" gin_trgm_ops);

DROP INDEX IF EXISTS "Product_crossCode_norm_trgm_idx";
DROP INDEX IF EXISTS "Product_crossCode_trgm_idx";

ALTER TABLE "Product" DROP COLUMN "crossCode";
