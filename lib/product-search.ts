/**
 * Unified product search WHERE builder used by the autocomplete API route,
 * repair-order server action, and admin products page.
 *
 * Cross-code matching is separator-agnostic: "1987435146" matches DB values
 * stored as "1 987 435 146", "BOSCH: 1 987 435 146", "1-987-435-14", etc.
 *
 * Relies on the DB function and index created by migration
 * 20260620000000_add_normalize_code_indexes:
 *   - normalize_code(text)             — strips non-alphanumeric chars
 *   - Product_crossCode_norm_trgm_idx  — GIN trigram index on that expression
 */

import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"

const MIN_QUERY_LEN = 2

function normalizeCode(raw: string): string {
  return (raw || "").toUpperCase().trim().replace(/[^A-Z0-9]/g, "")
}

/**
 * Returns a Prisma `where` object that searches products by sku, code,
 * crossCode (separator-agnostic) and title. Already includes `isActive: true`.
 *
 * Returns `{}` when the query is too short.
 *
 * The crossCode pre-query uses `normalize_code()` which hits the GIN trigram
 * index — no sequential scan.
 */
export async function buildProductSearchWhere(query: string) {
  const qTrim = (query ?? "").trim()
  if (qTrim.length < MIN_QUERY_LEN) return {}

  const normPattern = `%${normalizeCode(qTrim)}%`

  const crossCodeRows = await prisma.$queryRaw<{ id: number }[]>(
    Prisma.sql`
      SELECT id
      FROM   "Product"
      WHERE  "isActive" = true
        AND  normalize_code("crossCode") ILIKE ${normPattern}
    `
  )
  const crossCodeIds = crossCodeRows.map((r) => r.id)

  return {
    isActive: true,
    OR: [
      { sku: { contains: qTrim, mode: "insensitive" as const } },
      { code: { contains: qTrim, mode: "insensitive" as const } },
      { crossCode: { contains: qTrim, mode: "insensitive" as const } },
      ...(crossCodeIds.length > 0 ? [{ id: { in: crossCodeIds } }] : []),
      { title: { contains: qTrim, mode: "insensitive" as const } },
    ],
  }
}
