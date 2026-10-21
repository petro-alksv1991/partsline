export type CrossCodeRow = { crossCode: string }

/** A-Z and digits only, uppercased. Same rule as normalize_code in Postgres. */
export function normalizeCrossCodeValue(value: string): string {
  return (value ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "")
}

/**
 * Split the admin field the same way the product page reads it: on commas
 * and line breaks. Each piece is kept as written, including the brand.
 */
export function parseCrossCodeText(raw: string | null | undefined): string[] {
  if (!raw) return []
  return raw
    .split(/[,;\r\n]+/)
    .map((part) => part.trim())
    .filter(Boolean)
}

/** The reference after the first colon. Without a colon, the whole fragment. */
export function crossCodeReference(crossCode: string): string {
  const colon = crossCode.indexOf(":")
  if (colon === -1) return crossCode.trim()
  return crossCode.slice(colon + 1).trim()
}

function tidyToken(value: string): string {
  return value.trim().replace(/\s+/g, " ")
}

function hasDigit(value: string): boolean {
  return /\d/.test(value)
}

function hasLetter(value: string): boolean {
  return /\p{L}/u.test(value)
}

/** Car or parts brand: letters, no digits. "VW", "Peugeot", "MANN-FILTER". */
function looksLikeBrand(value: string): boolean {
  const text = tidyToken(value)
  if (!text || text.length > 40 || hasDigit(text) || !hasLetter(text)) return false
  return !text.includes(":")
}

/** OE / cross number: must contain a digit. "4E0 411 317D", "V7 634 711 80". */
function looksLikeCode(value: string): boolean {
  const text = tidyToken(value)
  if (!text || text.length > 80 || !hasDigit(text)) return false
  return !text.includes(":")
}

function formatBrandCode(brand: string, code: string): string {
  return `${tidyToken(brand)}: ${tidyToken(code)}`
}

/**
 * One fragment to "Brand: code" when the brand and the number are swapped
 * or separated by a dash. Returns null when this fragment is only a brand
 * or only a number.
 */
function rewriteSingle(part: string): string | null {
  const text = tidyToken(part)
  const colon = text.indexOf(":")
  if (colon !== -1) {
    const left = text.slice(0, colon)
    const right = text.slice(colon + 1)
    if (looksLikeBrand(left) && looksLikeCode(right)) return formatBrandCode(left, right)
    if (looksLikeCode(left) && looksLikeBrand(right)) return formatBrandCode(right, left)
    if (tidyToken(left) && tidyToken(right)) {
      return `${tidyToken(left)}: ${tidyToken(right)}`
    }
    return null
  }

  const dash = text.match(/^(.*)\s+[-–—]\s+(.*)$/)
  if (dash) {
    const left = dash[1]
    const right = dash[2]
    if (looksLikeBrand(left) && looksLikeCode(right)) return formatBrandCode(left, right)
    if (looksLikeCode(left) && looksLikeBrand(right)) return formatBrandCode(right, left)
  }

  return null
}

/**
 * Admin input to one "Brand: code" per line.
 * "VW, 4E0 411 317D" and "V7 634 711 80 - Peugeot" become the template.
 * A number typed alone stays a number: there is no brand to put before the colon.
 */
export function canonicalizeCrossCodeText(raw: string | null | undefined): string {
  if (!raw?.trim()) return ""

  const entries: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim().replace(/[,;]+\s*$/, "")
    if (!trimmed) continue

    const parts = trimmed.split(/[,;]+/).map((part) => part.trim()).filter(Boolean)
    for (let i = 0; i < parts.length; i++) {
      const rewritten = rewriteSingle(parts[i])
      if (rewritten) {
        entries.push(rewritten)
        continue
      }

      const next = parts[i + 1]
      if (
        next &&
        looksLikeBrand(parts[i]) &&
        looksLikeCode(next) &&
        !rewriteSingle(next)
      ) {
        entries.push(formatBrandCode(parts[i], next))
        i++
        continue
      }

      entries.push(tidyToken(parts[i]))
    }
  }

  return entries
    .filter(Boolean)
    .map((entry) => (entry.endsWith(",") ? entry : `${entry},`))
    .join("\n")
}

/** One original reference per line, for the product form and the product page. */
export function serializeCrossCodes(rows: { crossCode: string }[]): string {
  return rows
    .map((row) => row.crossCode.trim())
    .filter(Boolean)
    .map((value) => (value.endsWith(",") ? value : `${value},`))
    .join("\n")
}

const MARKER_SEARCH_LIMIT = 30

/** Same codeNorm as a product cross-code: reference after ":", then A-Z and digits only. */
export function markerCodeNorms(values: string[]) {
  const codeNorms: string[] = []
  const seen = new Set<string>()

  for (const value of values) {
    if (codeNorms.length >= MARKER_SEARCH_LIMIT) break
    const text = value.trim()
    if (!text || text.length > 200) continue
    const norm = normalizeCrossCodeValue(crossCodeReference(text))
    if (!norm || seen.has(norm)) continue
    seen.add(norm)
    codeNorms.push(norm)
  }

  return codeNorms
}

export function toCrossCodeRecords(raw: string | null | undefined) {
  return parseCrossCodeText(canonicalizeCrossCodeText(raw)).map((crossCode) => ({
    crossCode,
    codeNorm: normalizeCrossCodeValue(crossCodeReference(crossCode)),
    normalized: normalizeCrossCodeValue(crossCode),
  }))
}

type CrossCodeRecord = ReturnType<typeof toCrossCodeRecords>[number]

/**
 * Rows that are still in the list keep their id: scheme markers point at
 * ProductCrossCode.id and must survive an ordinary product save.
 * A row matches when only spacing or punctuation differs; its text is rewritten.
 */
export function planCrossCodeUpdate(
  existing: { id: number; crossCode: string }[],
  raw: string | null | undefined,
) {
  const unmatched = new Map<string, { id: number; crossCode: string }[]>()
  for (const row of existing) {
    const key = normalizeCrossCodeValue(row.crossCode)
    const rows = unmatched.get(key) ?? []
    rows.push(row)
    unmatched.set(key, rows)
  }

  const create: CrossCodeRecord[] = []
  const update: { id: number; data: CrossCodeRecord }[] = []
  for (const record of toCrossCodeRecords(raw)) {
    const row = unmatched.get(record.normalized)?.shift()
    if (!row) create.push(record)
    else if (row.crossCode !== record.crossCode) update.push({ id: row.id, data: record })
  }

  const deleteIds = [...unmatched.values()].flat().map((row) => row.id)
  return { deleteIds, create, update }
}
