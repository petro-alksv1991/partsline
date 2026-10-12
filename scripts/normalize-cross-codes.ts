import "dotenv/config"
import { writeFileSync } from "node:fs"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "@prisma/client"
import { normalizeCrossCodes } from "./cross-code-normalizer"

const OUTPUT_PATH = "scripts/normalized-cross-codes.txt"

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
