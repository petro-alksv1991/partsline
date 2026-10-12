import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"

/**
 * Correct cross-code template: "brand: code" (for example "Peugeot: 98 086 471 80").
 * Rows stored as "code - brand" (for example "98 086 471 80 - Peugeot") are invalid.
 */
const REVERSED_TEMPLATE = /^(.+?)\s+-\s+(.+)$/

function isInvalidCrossCode(value: string): boolean {
  const trimmed = value.trim().replace(/,+\s*$/, "")
  if (!trimmed) return false

  const colon = trimmed.indexOf(":")
  if (colon > 0) {
    const brand = trimmed.slice(0, colon).trim()
    const code = trimmed.slice(colon + 1).trim()
    if (brand && code) return false
  }

  return REVERSED_TEMPLATE.test(trimmed)
}

async function main() {
  const adapter = new PrismaPg({
    connectionString: process.env.DATABASE_URL,
  })
  const prisma = new PrismaClient({ adapter })

  try {
    const rows = await prisma.productCrossCode.findMany({
      select: { productId: true, crossCode: true },
      orderBy: [{ productId: "asc" }, { id: "asc" }],
    })

    const byProduct = new Map<number, string[]>()
    for (const row of rows) {
      if (!isInvalidCrossCode(row.crossCode)) continue
      const list = byProduct.get(row.productId) ?? []
      list.push(row.crossCode.trim())
      byProduct.set(row.productId, list)
    }

    const productIds = [...byProduct.keys()]
    console.log(productIds.join("\n"))
    console.error(`products: ${productIds.length}`)
    for (const [productId, codes] of byProduct) {
      for (const code of codes) {
        console.error(`${productId}\t${code}`)
      }
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
