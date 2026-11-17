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

  const norm = normalizeCode(qTrim)

  return {
    isActive: true,
    OR: [
      { sku: { contains: qTrim, mode: "insensitive" as const } },
      { code: { contains: qTrim, mode: "insensitive" as const } },
      { title: { contains: qTrim, mode: "insensitive" as const } },
      {
        crossCodes: {
          some: {
            OR: [
              { crossCode: { contains: qTrim, mode: "insensitive" as const } },
              ...(norm ? [{ normalized: { contains: norm } }] : []),
            ],
          },
        },
      },
    ],
  }
}

function storefrontMatchSql(qTrim: string, needle: string | null): Prisma.Sql {
  const like = `%${qTrim}%`
  const titleOrCode = Prisma.sql`
    p."isActive" = true
    AND (p.title ILIKE ${like} OR p.code ILIKE ${like})
  `
  if (!needle) return titleOrCode

  return Prisma.sql`
    p."isActive" = true
    AND (
      p.title ILIKE ${like}
      OR p.code ILIKE ${like}
      OR p.id IN (
        SELECT c."productId"
        FROM "ProductCrossCode" c
        WHERE c.normalized LIKE ${"%" + needle + "%"}
      )
    )
  `
}

const storefrontOrderSql = (qTrim: string) => Prisma.sql`
  ORDER BY
    CASE
      WHEN p."quantityStore" > 0 THEN 0
      WHEN p."quantityStock" > 0 THEN 1
      ELSE 2
    END,
    CASE
      WHEN lower(btrim(coalesce(p.code, ''))) = lower(${qTrim}) THEN 0
      ELSE 1
    END,
    p.title COLLATE "fr-FR-x-icu",
    p.id
`

/**
 * Active products whose title or code contains the raw query, or whose
 * cross-code rows contain the normalized needle.
 * Store stock (En stock) comes first, then transit warehouse only
 * (Entrepôt de transit), then products with neither.
 * Exact code matches and title order are kept inside each group.
 * Returns null when the trimmed query is shorter than 3 characters.
 * `total` is omitted unless `includeTotal` is set (autocomplete does not need it).
 */
export async function searchStorefrontProductIds(
  query: string,
  limit: number,
  offset: number,
  options?: { includeTotal?: boolean },
): Promise<{ ids: number[]; total: number } | null> {
  const qTrim = (query ?? "").trim()
  if (qTrim.length < STOREFRONT_MIN_QUERY_LEN) return null

  const needle = crossCodeNeedle(qTrim)
  const where = storefrontMatchSql(qTrim, needle)
  const order = storefrontOrderSql(qTrim)

  const idQuery = prisma.$queryRaw<{ id: number }[]>(Prisma.sql`
    SELECT p.id
    FROM "Product" p
    WHERE ${where}
    ${order}
    LIMIT ${limit}
    OFFSET ${offset}
  `)

  if (!options?.includeTotal) {
    const rows = await idQuery
    return { ids: rows.map((row) => row.id), total: 0 }
  }

  const [rows, countRows] = await Promise.all([
    idQuery,
    prisma.$queryRaw<{ n: number }[]>(Prisma.sql`
      SELECT count(*)::int AS n
      FROM "Product" p
      WHERE ${where}
    `),
  ])

  return {
    ids: rows.map((row) => row.id),
    total: Number(countRows[0]?.n ?? 0),
  }
}
