import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import { crossCodeNeedle, STOREFRONT_MIN_QUERY_LEN } from "./storefront-search"

const MIN_QUERY_LEN = 2

function normalizeCode(raw: string): string {
  return (raw || "").toUpperCase().trim().replace(/[^A-Z0-9]/g, "")
}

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

/**
 * Storefront WHERE: active products whose title or code contains the raw
 * query, or whose crossCode matches the normalized needle.
 * Returns null when the trimmed query is shorter than 3 characters.
 */
export async function buildStorefrontSearchWhere(query: string) {
  const qTrim = (query ?? "").trim()
  if (qTrim.length < STOREFRONT_MIN_QUERY_LEN) return null

  const needle = crossCodeNeedle(qTrim)
  const crossCodeIds = needle
    ? (
        await prisma.$queryRaw<{ id: number }[]>(
          Prisma.sql`
            SELECT id
            FROM   "Product"
            WHERE  "isActive" = true
              AND  normalize_code("crossCode") ILIKE ${"%" + needle + "%"}
          `
        )
      ).map((r) => r.id)
    : []

  return {
    isActive: true,
    OR: [
      { title: { contains: qTrim, mode: "insensitive" as const } },
      { code: { contains: qTrim, mode: "insensitive" as const } },
      ...(crossCodeIds.length > 0 ? [{ id: { in: crossCodeIds } }] : []),
    ],
  }
}
