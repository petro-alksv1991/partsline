import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { autoPartsBrands } from "../../lib/autoPartsBrands";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

function manufacturerNames(brands: readonly string[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];

  for (const brand of brands) {
    const name = brand.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }

  return names;
}

async function main() {
  const names = manufacturerNames(autoPartsBrands);
  const result = await prisma.manufacturer.createMany({
    data: names.map((name) => ({ name })),
    skipDuplicates: true,
  });

  console.log(
    `Manufacturers: ${names.length} in source, ${result.count} inserted, ${names.length - result.count} already existed`,
  );
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
