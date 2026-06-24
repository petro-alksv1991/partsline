-- Enable pg_trgm extension for fast ILIKE / LIKE queries
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram (GIN) indexes for fast substring search on title, sku, code, crossCode.
-- GIN supports arbitrarily long values (no 8191-byte B-tree limit).
CREATE INDEX IF NOT EXISTS "Product_title_trgm_idx"     ON "Product" USING GIN ("title"     gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_sku_trgm_idx"       ON "Product" USING GIN ("sku"       gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_code_trgm_idx"      ON "Product" USING GIN ("code"      gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Product_crossCode_trgm_idx" ON "Product" USING GIN ("crossCode" gin_trgm_ops);
