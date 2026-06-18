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

// ─── Shared SQL fragments ─────────────────────────────────────────────────────
//
// Strategy (two-phase CTE):
//
//  fast        — ILIKE on the trgm-indexed columns (title, sku, code, crossCode).
//                Uses both the original user query AND the normalised query so that
//                "28.0002-1214.2" and "28000212142" both hit the same index.
//
//  norm_search — regexp_replace full-table scan.  Guarded by
//                NOT EXISTS (SELECT 1 FROM fast): PostgreSQL evaluates the predicate
//                only once; if `fast` already has rows the guard is FALSE and the
//                entire scan is skipped.  This fires only when the fast path returned
//                nothing — e.g. user types "28000212142" and every DB row stores
//                "28.0002-1214.2".
//
// The GIN trigram indexes (migration 20260612200000_add_search_indexes) make the
// ILIKE conditions fast even for large tables.

// ─── Autocomplete ─────────────────────────────────────────────────────────────

/**
 * Returns up to 8 autocomplete suggestions as a single parameterised query.
 * Fast path uses indexed ILIKE; slow regexp path runs only when fast returns nothing.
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
      WHERE NOT EXISTS (SELECT 1 FROM fast)
        AND "isActive" = true
        AND (
              regexp_replace(upper(COALESCE(sku,           '')), '[^A-Z0-9]', '', 'g') LIKE ${likeN}
           OR regexp_replace(upper(COALESCE(code,          '')), '[^A-Z0-9]', '', 'g') LIKE ${likeN}
           OR regexp_replace(upper(COALESCE("crossCode",   '')), '[^A-Z0-9]', '', 'g') LIKE ${likeN}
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
 * Returns matching rows (with joined image + category) and the total match count.
 * Same two-phase CTE as autocomplete; regexp path is skipped when fast has results.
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
      WHERE NOT EXISTS (SELECT 1 FROM fast)
        AND "isActive" = true
        AND (
              regexp_replace(upper(COALESCE(sku,           '')), '[^A-Z0-9]', '', 'g') LIKE ${likeN}
           OR regexp_replace(upper(COALESCE(code,          '')), '[^A-Z0-9]', '', 'g') LIKE ${likeN}
           OR regexp_replace(upper(COALESCE("crossCode",   '')), '[^A-Z0-9]', '', 'g') LIKE ${likeN}
        )
    ),
    combined AS (
      SELECT id FROM fast
      UNION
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
