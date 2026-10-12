import "dotenv/config"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { crossCodeReference, normalizeCrossCodeValue } from "../lib/cross-codes"
import { normalizeCrossCodes } from "./cross-code-normalizer"

function toRecords(productId: number, lines: string[]) {
  return lines.map((crossCode) => ({
    productId,
    crossCode,
    codeNorm: normalizeCrossCodeValue(crossCodeReference(crossCode)),
    normalized: normalizeCrossCodeValue(crossCode),
  }))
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
        crossCodes: {
          select: { crossCode: true },
          orderBy: { id: "asc" },
        },
      },
      orderBy: { id: "asc" },
    })

    let updated = 0
    let skipped = 0

    for (const product of products) {
      if (product.crossCodes.length === 0) {
        skipped++
        continue
      }

      const raw = product.crossCodes.map((row) => row.crossCode)
      const { lines, changed } = normalizeCrossCodes(raw)
      if (!changed) {
        skipped++
        continue
      }

      const records = toRecords(product.id, lines)
      await prisma.$transaction(async (tx) => {
        await tx.productCrossCode.deleteMany({ where: { productId: product.id } })
        for (let i = 0; i < records.length; i += 500) {
          await tx.productCrossCode.createMany({ data: records.slice(i, i + 500) })
        }
      }, { timeout: 30_000 })
      updated++
      if (updated % 50 === 0) console.log(`updated ${updated}`)
    }

    console.log(`updated products: ${updated}`)
    console.log(`unchanged products: ${skipped}`)
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
