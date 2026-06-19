/**
 * Migration ciblée — corrige 3 slugs spécifiques identifiés lors de l'audit.
 * IDs : 91, 98, 76.
 *
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod_url> npx tsx scripts/fix-slugs-targeted.ts
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod_url> npx tsx scripts/fix-slugs-targeted.ts --apply
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });
const DRY_RUN = !process.argv.includes('--apply');

const FIXES: Record<number, string> = {
  91: 'rservoir-de-liquide-de-direction-assiste',
  98: 'systme-d-essuie-glaces',
  76: 'silent-bloc-d-essieu',
};

async function main() {
  const cats = await prisma.category.findMany({
    where:  { id: { in: Object.keys(FIXES).map(Number) } },
    select: { id: true, name: true, slug: true },
    orderBy: { id: 'asc' },
  });

  console.log(`${DRY_RUN ? '[DRY-RUN] ' : ''}Migration ciblée — ${cats.length} catégorie(s) :\n`);

  for (const c of cats) {
    const targetSlug = FIXES[c.id];
    if (!targetSlug) continue;
    console.log(`  [id=${c.id}] "${c.name}"`);
    console.log(`    AVANT : "${c.slug}"`);
    console.log(`    APRÈS : "${targetSlug}"\n`);
  }

  if (DRY_RUN) {
    console.log('→ Mode dry-run. Relancez avec --apply pour appliquer.');
    return;
  }

  for (const c of cats) {
    const targetSlug = FIXES[c.id];
    if (!targetSlug) continue;
    await prisma.category.update({ where: { id: c.id }, data: { slug: targetSlug } });
    console.log(`  ✅ [id=${c.id}] "${c.slug}" → "${targetSlug}"`);
  }
  console.log(`\n✅ ${cats.length} slug(s) mis à jour.`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
