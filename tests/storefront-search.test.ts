import { describe, expect, it } from "vitest"
import {
  STOREFRONT_MIN_QUERY_LEN,
  compareStorefrontProducts,
  crossCodeNeedle,
  isExactCodeMatch,
} from "../lib/storefront-search"

describe("crossCodeNeedle", () => {
  it("strips separators the same way as normalize_code", () => {
    expect(crossCodeNeedle("1 987-435.146")).toBe("1987435146")
    expect(crossCodeNeedle("BOSCH: 1/987_435")).toBe("BOSCH1987435")
  })

  it("returns null when fewer than 3 alphanumeric characters remain", () => {
    expect(crossCodeNeedle("ab")).toBeNull()
    expect(crossCodeNeedle(".a.")).toBeNull()
    expect(crossCodeNeedle("...")).toBeNull()
    expect(crossCodeNeedle("a..b")).toBeNull()
  })

  it("keeps a text query that is long enough", () => {
    expect(crossCodeNeedle("filtre")).toBe("FILTRE")
    expect(STOREFRONT_MIN_QUERY_LEN).toBe(3)
  })
})

describe("isExactCodeMatch", () => {
  it("matches the whole code, ignoring case and surrounding spaces", () => {
    expect(isExactCodeMatch("AbC", "abc")).toBe(true)
    expect(isExactCodeMatch(" abc ", "ABC")).toBe(true)
  })

  it("does not treat a partial code as exact", () => {
    expect(isExactCodeMatch("abc-1", "abc")).toBe(false)
    expect(isExactCodeMatch(null, "abc")).toBe(false)
    expect(isExactCodeMatch("", "abc")).toBe(false)
  })
})

describe("compareStorefrontProducts", () => {
  const query = "ZX9"

  it("puts the exact code before any other title", () => {
    const exact = { code: "zx9", title: "Zzz dernier" }
    const other = { code: "OTHER", title: "Aaa premier" }
    expect(compareStorefrontProducts(exact, other, query)).toBeLessThan(0)
    expect(compareStorefrontProducts(other, exact, query)).toBeGreaterThan(0)
  })

  it("sorts the exact-code group and the rest by French title", () => {
    const banane = { code: "ZX9", title: "Banane" }
    const pomme = { code: "zx9", title: "Pomme" }
    const alpha = { code: "NO", title: "Alpha" }
    const zinc = { code: null, title: "Zinc" }
    const hits = [pomme, zinc, banane, alpha]
    hits.sort((a, b) => compareStorefrontProducts(a, b, query))
    expect(hits.map((h) => h.title)).toEqual(["Banane", "Pomme", "Alpha", "Zinc"])
  })
})
