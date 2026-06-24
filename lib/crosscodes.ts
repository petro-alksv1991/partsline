// lib/crosscodes.ts

import { prisma } from '@/lib/prisma';

export const MIN_CODE_LEN = 3;

/**
 * Normalizes a part-code query:
 *  1. Extracts the part after the LAST colon (e.g. "AMAZON (ASIN): B009P8G3O0" → "B009P8G3O0").
 *  2. Strips every non-alphanumeric character.
 *  3. Uppercases.
 */
export function normalizePartCode(raw: string): string {
  const s = (raw || '').toUpperCase().trim();
  const afterColon = s.includes(':') ? s.split(':').pop()!.trim() : s;
  return afterColon.replace(/[^A-Z0-9]/g, '');
}

// ─── Types ────────────────────────────────────────────────────────────────────

export type AutocompleteRow = {
  id: number;
  title: string;
  slug: string;
  sku: string | null;
  code: string | null;
  image_url: string | null;
};

export type SearchProductRow = {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  sku: string | null;
  code: string | null;
  price: string;
  quantityStore: number;
  quantityStock: number;
  image_url: string | null;
  category_name: string | null;
  total_count: bigint;
};

// ─── Strategy ─────────────────────────────────────────────────────────────────
//
//  fast        — ILIKE on trgm-indexed columns (title, sku, code, crossCode).
//                Searches both the original user query and the normalised form
//                so that "28.0002-1214.2" and "28000212142" both use the index.
//
//  norm_search — uses normalize_code(col) LIKE '%...%' on sku/code/crossCode.
//                normalize_code() is a PostgreSQL IMMUTABLE function defined in
//                migration 20260620000000; GIN trgm expression indexes exist on
//                it, so this path is index-backed and as fast as the ILIKE path.
//                Handles "5425400" → "54.254.00", "MS6478C" → "MS-6478C", etc.
//
//                *** NOT guarded by NOT EXISTS ***
//                norm_search always runs; it only excludes IDs already found by
//                fast (via `id NOT IN`).  This is critical: if fast finds product
//                A (title contains "5425400"), norm_search must still find product
//                B (crossCode = "54.254.00") — both belong in the result set.
//
// GIN trgm indexes (migrations 20260612200000 + 20260620000000) make both paths
// fast on large tables.

// ─── Autocomplete ─────────────────────────────────────────────────────────────

/**
 * Returns up to 8 autocomplete suggestions using a single parameterised query.
 *
 * fast       → indexed ILIKE, always runs, LIMIT 8
 * norm_search → regexp scan on rows NOT already in fast, LIMIT 8
 * final result → UNION, re-sorted, LIMIT 8
 */
export async function rawAutocomplete(q: string): Promise<AutocompleteRow[]> {
  const original = q.trim();
  if (original.length < 2) return [];

  const norm = normalizePartCode(original);
  const likeO = `%${original}%`;
  const likeN = `%${norm.length >= MIN_CODE_LEN ? norm : original}%`;

  return prisma.$queryRaw<AutocompleteRow[]>`
    WITH fast AS (
      SELECT id FROM "Product"
      WHERE "isActive" = true
        AND (
              title          ILIKE ${likeO}
           OR sku            ILIKE ${likeO} OR sku            ILIKE ${likeN}
           OR code           ILIKE ${likeO} OR code           ILIKE ${likeN}
           OR "crossCode"    ILIKE ${likeO} OR "crossCode"    ILIKE ${likeN}
        )
      ORDER BY title ASC
      LIMIT 8
    ),
    norm_search AS (
      SELECT id FROM "Product"
      WHERE "isActive" = true
        AND id NOT IN (SELECT id FROM fast)
        AND (
              normalize_code(sku)           LIKE ${likeN}
           OR normalize_code(code)          LIKE ${likeN}
           OR normalize_code("crossCode")   LIKE ${likeN}
        )
      ORDER BY title ASC
      LIMIT 8
    )
    SELECT
      p.id,
      p.title,
      p.slug,
      p.sku,
      p.code,
      pi.url AS image_url
    FROM (SELECT id FROM fast UNION ALL SELECT id FROM norm_search) ids
    JOIN "Product" p ON p.id = ids.id
    LEFT JOIN LATERAL (
      SELECT url FROM "ProductImage"
      WHERE "productId" = p.id
      ORDER BY position ASC
      LIMIT 1
    ) pi ON true
    ORDER BY p.title ASC
    LIMIT 8
  `;
}

// ─── Search page ──────────────────────────────────────────────────────────────

/**
 * Full product search with pagination.
 * Same two-phase CTE: fast (indexed) + norm_search (regexp on rows not in fast).
 * COUNT(*) OVER() returns total matches without a separate count query.
 */
export async function rawSearchProducts(
  q: string,
  skip: number,
  take: number,
): Promise<{ rows: SearchProductRow[]; total: number }> {
  const original = q.trim();
  if (original.length < 2) return { rows: [], total: 0 };

  const norm = normalizePartCode(original);
  const likeO = `%${original}%`;
  const likeN = `%${norm.length >= MIN_CODE_LEN ? norm : original}%`;

  const rows = await prisma.$queryRaw<SearchProductRow[]>`
    WITH fast AS (
      SELECT id FROM "Product"
      WHERE "isActive" = true
        AND (
              title          ILIKE ${likeO}
           OR sku            ILIKE ${likeO} OR sku            ILIKE ${likeN}
           OR code           ILIKE ${likeO} OR code           ILIKE ${likeN}
           OR "crossCode"    ILIKE ${likeO} OR "crossCode"    ILIKE ${likeN}
        )
    ),
    norm_search AS (
      SELECT id FROM "Product"
      WHERE "isActive" = true
        AND id NOT IN (SELECT id FROM fast)
        AND (
              normalize_code(sku)           LIKE ${likeN}
           OR normalize_code(code)          LIKE ${likeN}
           OR normalize_code("crossCode")   LIKE ${likeN}
        )
    ),
    combined AS (
      SELECT id FROM fast
      UNION ALL
      SELECT id FROM norm_search
    )
    SELECT
      p.id,
      p.slug,
      p.title,
      p.description,
      p.sku,
      p.code,
      p.price::text         AS price,
      p."quantityStore"     AS "quantityStore",
      p."quantityStock"     AS "quantityStock",
      pi.url                AS image_url,
      cat.name              AS category_name,
      COUNT(*) OVER()       AS total_count
    FROM combined
    JOIN "Product" p ON p.id = combined.id
    LEFT JOIN LATERAL (
      SELECT url FROM "ProductImage"
      WHERE "productId" = p.id
      ORDER BY position ASC
      LIMIT 1
    ) pi ON true
    LEFT JOIN "Category" cat ON cat.id = p."categoryId"
    ORDER BY p.title ASC
    LIMIT ${take} OFFSET ${skip}
  `;

  const total = rows.length > 0 ? Number(rows[0].total_count) : 0;
  return { rows, total };
}
