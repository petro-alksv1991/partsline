/**
 * Unified product search WHERE builder used by both the autocomplete API
 * route and the repair-order server action. Keeping them in sync ensures
 * the same set of products (and quantities) appears in both places.
 */

const MIN_QUERY_LEN = 2

/**
 * Strips a brand-prefix ("BRAND:") if present, then removes every character
 * that is not an ASCII letter or digit. Works for part codes like
 * "BOSCH:1234ABC" → "1234ABC" and plain codes like "1234ABC" → "1234ABC".
 */
function normalizeCode(raw: string): string {
  const s = (raw || "").toUpperCase().trim()
  const afterColon = s.includes(":") ? s.split(":").pop()! : s
  return afterColon.replace(/\s/g, "").replace(/[^A-Z0-9]/g, "")
}

/**
 * Returns a Prisma `where` object that searches products by sku, code,
 * crossCode and title. Already includes `isActive: true`.
 *
 * Returns an empty object `{}` when the query is too short.
 */
export function buildProductSearchWhere(query: string) {
  const qTrim = (query ?? "").trim()
  if (qTrim.length < MIN_QUERY_LEN) return {}

  const codeNorm = normalizeCode(qTrim)
  // When the user types "BOSCH:1234ABC", search for the part after the colon.
  const codeRaw = qTrim.includes(":")
    ? qTrim.split(":").pop()!.trim().replace(/\s/g, "")
    : qTrim.replace(/\s/g, "")

  return {
    isActive: true,
    OR: [
      { sku: { contains: codeRaw, mode: "insensitive" as const } },
      { code: { contains: codeRaw, mode: "insensitive" as const } },
      { crossCode: { contains: codeRaw, mode: "insensitive" as const } },
      { crossCode: { contains: codeNorm, mode: "insensitive" as const } },
      { crossCode: { contains: qTrim, mode: "insensitive" as const } },
      { title: { contains: qTrim, mode: "insensitive" as const } },
    ],
  }
}
