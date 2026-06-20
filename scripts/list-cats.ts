import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });
async function main() {
  const cats = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, parentId: true, parent: { select: { slug: true, name: true } } },
    orderBy: [{ parentId: 'asc' }, { id: 'asc' }],
  });
  const counts = await prisma.product.groupBy({ by: ['categoryId'], where: { isActive: true }, _count: { id: true } });
  const countMap = Object.fromEntries(counts.map((c: any) => [c.categoryId, c._count.id]));
  for (const c of cats) {
    const stock = (countMap as any)[c.id] ?? 0;
    const parent = c.parent ? c.parent.slug : 'ROOT';
    console.log(JSON.stringify({ id: c.id, slug: c.slug, name: c.name, parent, stock }));
  }
}
main().catch(console.error).finally(() => prisma.$disconnect());
