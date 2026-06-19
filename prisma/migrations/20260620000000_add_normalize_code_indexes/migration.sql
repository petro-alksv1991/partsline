-- ---------------------------------------------------------------------------
-- normalize_code(text) → text
--
-- Strips every character that is not A-Z or 0-9 from an UPPER-CASED copy of
-- the input.  This is exactly what lib/crosscodes.ts does in JavaScript before
-- building the LIKE pattern for the norm_search CTE.
--
-- IMMUTABLE + PARALLEL SAFE lets PostgreSQL:
--   1. Use the function inside expression indexes.
--   2. Cache the result per input value during a query.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION normalize_code(s TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
PARALLEL SAFE
AS $$
  SELECT regexp_replace(upper(COALESCE(s, '')), '[^A-Z0-9]', '', 'g')
$$;

-- ---------------------------------------------------------------------------
-- GIN trigram indexes on the normalised expression.
--
-- With these indexes, a query such as
--   normalize_code(code) LIKE '%5425400%'
-- uses the GIN trgm index instead of a full sequential scan.
--
-- No columns are added; no existing data is changed.
-- Building these indexes requires one read-only scan of the table.
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Product_sku_norm_trgm_idx"
  ON "Product" USING GIN (normalize_code(sku) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Product_code_norm_trgm_idx"
  ON "Product" USING GIN (normalize_code(code) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS "Product_crossCode_norm_trgm_idx"
  ON "Product" USING GIN (normalize_code("crossCode") gin_trgm_ops);
