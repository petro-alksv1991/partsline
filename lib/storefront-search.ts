import { normalizeRef } from "./matching/normalizeRef"

/** Storefront search (header + /search) ignores queries shorter than this. */
export const STOREFRONT_MIN_QUERY_LEN = 3

/**
 * Needle for cross-code search (`ProductCrossCode.normalized LIKE`).
 * Returns null when fewer than 3 alphanumeric characters remain, so a query
 * like ".a." does not match every cross-code that contains "A".
 */
export function crossCodeNeedle(query: string): string | null {
  const norm = normalizeRef((query ?? "").trim())
  if (norm.length < STOREFRONT_MIN_QUERY_LEN) return null
  return norm
}

/** Case-insensitive equality on the whole code, after trimming. */
export function isExactCodeMatch(code: string | null | undefined, query: string): boolean {
  const left = (code ?? "").trim().toLowerCase()
  const right = (query ?? "").trim().toLowerCase()
  if (!left || !right) return false
  return left === right
}

type StorefrontHit = { code: string | null; title: string }

/** Exact `code` first, then title A→Z (French, case-insensitive). */
export function compareStorefrontProducts(a: StorefrontHit, b: StorefrontHit, query: string): number {
  const rank = (code: string | null) => (isExactCodeMatch(code, query) ? 0 : 1)
  const byRank = rank(a.code) - rank(b.code)
  if (byRank !== 0) return byRank
  return (a.title ?? "").localeCompare(b.title ?? "", "fr", { sensitivity: "base" })
}
