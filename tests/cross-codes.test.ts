import { describe, expect, it } from "vitest"
import {
  canonicalizeCrossCodeText,
  parseCrossCodeText,
  serializeCrossCodes,
  toCrossCodeRecords,
} from "../lib/cross-codes"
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

describe("canonicalizeCrossCodeText", () => {
  it("turns a brand and a number separated by a comma into the template", () => {
    expect(canonicalizeCrossCodeText("VW, 4E0 411 317D")).toBe("VW: 4E0 411 317D,")
  })

  it("moves a brand written after a dash in front of the number", () => {
    expect(canonicalizeCrossCodeText("V7 634 711 80 - Peugeot")).toBe(
      "Peugeot: V7 634 711 80,",
    )
  })

  it("keeps a number typed without a brand", () => {
    expect(canonicalizeCrossCodeText("V7 634 711 80")).toBe("V7 634 711 80,")
  })

  it("leaves an already correct list unchanged", () => {
    const canonical = "MANN-FILTER: WK 6044,\nBOSCH: 1 987 435,"
    expect(canonicalizeCrossCodeText(canonical)).toBe(canonical)
  })

  it("does not glue two numbers into one reference", () => {
    expect(canonicalizeCrossCodeText("4E0 411 317D, 4E0 411 317E")).toBe(
      "4E0 411 317D,\n4E0 411 317E,",
    )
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

  it("stores the number without the brand so OEM search can match it", () => {
    expect(toCrossCodeRecords("VW, 4E0 411 317D")[0]).toMatchObject({
      crossCode: "VW: 4E0 411 317D",
      codeNorm: "4E0411317D",
    })
    expect(toCrossCodeRecords("V7 634 711 80 - Peugeot")[0]).toMatchObject({
      crossCode: "Peugeot: V7 634 711 80",
      codeNorm: "V763471180",
    })
    expect(toCrossCodeRecords("V7 634 711 80")[0]).toMatchObject({
      crossCode: "V7 634 711 80",
      codeNorm: "V763471180",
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
