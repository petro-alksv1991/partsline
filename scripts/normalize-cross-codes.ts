import "dotenv/config"
import { writeFileSync } from "node:fs"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"

const OUTPUT_PATH = "scripts/normalized-cross-codes.txt"

/** Hyphen, en dash, em dash, figure dash, horizontal bar. */
const DASH_SEPARATOR = /\s+[-–—‒―]\s+/
const DASH_TOKENS = new Set(["-", "–", "—", "‒", "―"])

/** Not a manufacturer. These tokens start a part number or a spec label. */
const NOT_A_BRAND = new Set([
  "logo",
  "oe",
  "ое",
  "wht",
  "lak",
  "cuk",
  "vkml",
  "vkpc",
  "vkma",
  "vkba",
  "numéro",
  "numero",
  "diamètre",
  "diametre",
  "type",
  "index",
  "article",
  "poids",
  "qualité",
  "qualite",
  "descriptif",
  "commodity",
  "date",
  "capacité",
  "capacite",
  "gamme",
  "fluide",
])

function clean(value: string): string {
  return value.trim().replace(/,+\s*$/, "")
}

function tokensOf(value: string): string[] {
  return value.split(/\s+/).filter(Boolean)
}

/** A part-number token contains a digit and is longer than a name fragment like "1A". */
function hasPartNumber(value: string): boolean {
  return tokensOf(value).some((token) => /\d/.test(token) && token.length >= 3)
}

/** "Peugeot: 98 086 471 80" — brand and code both present. */
function asBrandColonCode(value: string): string | null {
  const colon = value.indexOf(":")
  if (colon <= 0) return null
  const brand = value.slice(0, colon).trim()
  const code = value.slice(colon + 1).trim()
  if (!brand || !code) return null
  return `${brand}: ${code}`
}

/**
 * "98 086 471 80 - Peugeot" → "Peugeot: 98 086 471 80".
 * The left side must contain the part number. "ADR - Sakura Filter" is a brand, not a flip.
 */
function flipCodeBrand(value: string): string | null {
  const parts = value.split(DASH_SEPARATOR)
  if (parts.length < 2) return null
  const brand = parts[parts.length - 1].trim()
  const code = parts.slice(0, -1).join(" - ").trim()
  if (!code || !brand || !hasPartNumber(code)) return null
  if (hasPartNumber(brand)) return null
  if (!/^[\p{L}0-9]/u.test(brand) || !/\p{L}/u.test(brand)) return null
  return `${brand}: ${code}`
}

/** "logo\\t11-1123\\tMAXGEAR" and ".005.4070\\tREINE GERMANY". */
function flipTabSeparated(value: string): string | null {
  if (!value.includes("\t")) return null
  const parts = value.split("\t").map((part) => part.trim()).filter(Boolean)
  if (parts.length === 3 && /^logo$/i.test(parts[0]) && parts[1] && parts[2]) {
    return `${parts[2]}: ${parts[1]}`
  }
  if (
    parts.length === 2 &&
    !parts[0].includes(":") &&
    hasPartNumber(parts[0]) &&
    !hasPartNumber(parts[1]) &&
    /\p{L}/u.test(parts[1])
  ) {
    return `${parts[1]}: ${parts[0]}`
  }
  return null
}

function isLetterToken(token: string): boolean {
  return /^[\p{L}][\p{L}+.'&/()-]*$/u.test(token)
}

/**
 * "NISSAN 2789100Q0K" → "NISSAN: 2789100Q0K".
 * "SCT - MANNOL SB 2142" → "SCT - MANNOL: SB 2142".
 * "KNECHT LAK 891" → "KNECHT: LAK 891".
 */
function splitInlineBrandCode(value: string): string | null {
  const tokens = tokensOf(value)
  if (tokens.length < 2) return null
  if (NOT_A_BRAND.has(tokens[0].toLowerCase())) return null

  const brand: string[] = []
  let i = 0
  while (i < tokens.length) {
    const token = tokens[i]
    if (DASH_TOKENS.has(token) || token === "&") {
      if (brand.length === 0) return null
      brand.push(token)
      i++
      continue
    }
    if (!isLetterToken(token)) break
    const next = tokens[i + 1]
    const brandStarted = brand.some((part) => !DASH_TOKENS.has(part) && part !== "&")
    if (brandStarted && token.length <= 4 && next && /^\d/.test(next)) break
    if (!brandStarted && token.length < 3) return null
    brand.push(token)
    i++
  }

  if (i === 0 || i >= tokens.length) return null
  const code = tokens.slice(i).join(" ")
  if (!hasPartNumber(code)) return null
  return `${brand.join(" ")}: ${code}`
}

function isBrandOnly(value: string): boolean {
  if (value.length < 2 || value.length > 60) return false
  const tokens = tokensOf(value)
  if (tokens.length === 0 || tokens.length > 6) return false
  if (hasPartNumber(value)) return false
  if (!/\p{L}/u.test(value)) return false
  if (NOT_A_BRAND.has(tokens[0].toLowerCase())) return false
  return tokens.every((token) => isLetterToken(token) || DASH_TOKENS.has(token) || token === "&" || /^[\p{L}0-9]{1,2}$/u.test(token))
}

function isCode(value: string): boolean {
  if (value.length === 0 || value.length > 40) return false
  if (!hasPartNumber(value)) return false
  return !tokensOf(value).some((token) => /^\p{L}+$/u.test(token) && token.length >= 4)
}

const SPEC_LABEL = new Set([
  "numéro",
  "numero",
  "diamètre",
  "diametre",
  "type",
  "index",
  "article",
  "poids",
  "qualité",
  "qualite",
  "descriptif",
  "commodity",
  "date",
  "capacité",
  "capacite",
  "gamme",
  "fluide",
])

function isJunk(value: string): boolean {
  if (!value || value === ">") return true
  if (value.length > 80 && !value.includes(":")) return true
  const first = value.split(/[\s\t]+/)[0]?.toLowerCase() ?? ""
  return SPEC_LABEL.has(first)
}

type Normalized = { lines: string[]; changed: boolean }

function normalizeCrossCodes(rawCodes: string[]): Normalized {
  const lines: string[] = []
  const seen = new Set<string>()
  let pendingBrand: string | null = null
  let pendingUsed = false
  let changed = false

  function push(line: string, wasChanged: boolean) {
    if (!line || seen.has(line)) return
    seen.add(line)
    lines.push(line)
    if (wasChanged) changed = true
  }

  function flushUnusedBrand() {
    if (pendingBrand && !pendingUsed) push(pendingBrand, false)
    pendingBrand = null
    pendingUsed = false
  }

  for (const raw of rawCodes) {
    const value = clean(raw)
    if (isJunk(value)) continue

    const colon = asBrandColonCode(value)
    if (colon) {
      flushUnusedBrand()
      push(colon, false)
      continue
    }

    const fromTabs = flipTabSeparated(value)
    if (fromTabs) {
      flushUnusedBrand()
      push(fromTabs, true)
      continue
    }

    const flipped = flipCodeBrand(value)
    if (flipped) {
      flushUnusedBrand()
      push(flipped, true)
      continue
    }

    const inline = splitInlineBrandCode(value)
    if (inline) {
      flushUnusedBrand()
      push(inline, true)
      continue
    }

    if (isBrandOnly(value)) {
      flushUnusedBrand()
      pendingBrand = value
      continue
    }

    if (pendingBrand && isCode(value)) {
      push(`${pendingBrand}: ${value}`, true)
      pendingUsed = true
      continue
    }

    flushUnusedBrand()
    push(value, false)
  }

  flushUnusedBrand()

  return { lines, changed }
}

async function main() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  })
  const prisma = new PrismaClient({ adapter })

  try {
    const products = await prisma.product.findMany({
      select: {
        id: true,
        title: true,
        crossCodes: {
          select: { crossCode: true },
          orderBy: { id: "asc" },
        },
      },
      orderBy: { id: "asc" },
    })

    const blocks: string[] = []
    let changedProducts = 0

    for (const product of products) {
      if (product.crossCodes.length === 0) continue
      const { lines, changed } = normalizeCrossCodes(
        product.crossCodes.map((row) => row.crossCode),
      )
      if (!changed || lines.length === 0) continue
      changedProducts++
      const title = product.title.replace(/\s+/g, " ").trim() || `product ${product.id}`
      blocks.push(`****${title}**\n${lines.join("\n")}`)
    }

    writeFileSync(OUTPUT_PATH, `${blocks.join("\n\n")}\n`, "utf8")
    console.log(`${OUTPUT_PATH}`)
    console.log(`products: ${changedProducts}`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
