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

/** One original reference per line, for the product form and the product page. */
export function serializeCrossCodes(rows: { crossCode: string }[]): string {
  return rows
    .map((row) => row.crossCode.trim())
    .filter(Boolean)
    .map((value) => (value.endsWith(",") ? value : `${value},`))
    .join("\n")
}

export function toCrossCodeRecords(raw: string | null | undefined) {
  return parseCrossCodeText(raw).map((crossCode) => ({
    crossCode,
    codeNorm: normalizeCrossCodeValue(crossCodeReference(crossCode)),
    normalized: normalizeCrossCodeValue(crossCode),
  }))
}
