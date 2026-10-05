import { describe, expect, it } from "vitest"
import { parseCrossCodeText, serializeCrossCodes, toCrossCodeRecords } from "../lib/cross-codes"
import { normalizeCrossCodes } from "../utils/pages/product.helper"

const original = "MANN-FILTER:\tWK 6044,\nBOSCH: 1 987 435,"

describe("parseCrossCodeText", () => {
  it("keeps each reference as it was written", () => {
    expect(parseCrossCodeText(original)).toEqual([
      "MANN-FILTER:\tWK 6044",
      "BOSCH: 1 987 435",
    ])
  })
})

describe("toCrossCodeRecords", () => {
  it("stores the original text and a searchable form", () => {
    expect(toCrossCodeRecords("MANN-FILTER: WK 6044")[0]).toMatchObject({
      crossCode: "MANN-FILTER: WK 6044",
      codeNorm: "WK6044",
      normalized: "MANNFILTERWK6044",
    })
  })
})

describe("serializeCrossCodes", () => {
  it("feeds the product page the same brand and code as the old field", () => {
    const shown = normalizeCrossCodes(serializeCrossCodes(toCrossCodeRecords(original)))
      .filter((item) => item.name && item.code)
    const previous = normalizeCrossCodes(original).filter((item) => item.name && item.code)
    expect(shown).toEqual(previous)
  })
})
