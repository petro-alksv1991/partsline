/**
 * Script ponctuel — corrige les slugs de catégories générés avec l'ancienne slugify()
 * qui collait les mots après apostrophe ("d'embrayage" → "dembrayage" au lieu de "d-embrayage").
 *
 * Usage :
 *   DATABASE_URL=<prod_url> npx tsx scripts/fix-category-slugs.ts
 *
 * Sans --apply : mode dry-run (affiche les changements sans les appliquer).
 * Avec --apply  : applique les mises à jour en DB.
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL!,
  ssl: { rejectUnauthorized: false },
});
const prisma = new PrismaClient({ adapter });
const DRY_RUN = !process.argv.includes('--apply');

function slugifyOld(s: string): string {
  if (!s) return '';
  return s.toLowerCase().replace(/[^a-zа-яіїє0-9\s-]/gi, '').trim().replace(/\s+/g, '-');
}

function slugifyNew(s: string): string {
  if (!s) return '';
  return s
    .toLowerCase()
    .replace(/['''`]/g, ' ')
    .replace(/[^a-zа-яіїє0-9\s-]/gi, '')
    .trim()
    .replace(/\s+/g, '-');
}

async function main() {
  const cats = await prisma.category.findMany({
    select: { id: true, name: true, slug: true },
    orderBy: { id: 'asc' },
  });

  const toFix = cats.filter(c => {
    const oldSlug = slugifyOld(c.name);
    const newSlug = slugifyNew(c.name);
    // Ne corrige que si le slug actuel correspond à l'ancien slugify
    // (évite d'écraser les slugs saisis manuellement)
    return oldSlug !== newSlug && c.slug === oldSlug;
  });

  if (toFix.length === 0) {
    console.log('✅ Aucun slug à corriger.');
    return;
  }

  console.log(`${DRY_RUN ? '[DRY-RUN] ' : ''}${toFix.length} slug(s) à corriger :\n`);
  for (const c of toFix) {
    const fixed = slugifyNew(c.name);
    console.log(`  [id=${c.id}] "${c.name}"`);
    console.log(`    AVANT : ${c.slug}`);
    console.log(`    APRÈS : ${fixed}\n`);
  }

  if (DRY_RUN) {
    console.log('→ Mode dry-run. Relancez avec --apply pour appliquer.');
    return;
  }

  for (const c of toFix) {
    const fixed = slugifyNew(c.name);
    await prisma.category.update({ where: { id: c.id }, data: { slug: fixed } });
    console.log(`  ✅ [id=${c.id}] ${c.slug} → ${fixed}`);
  }
  console.log(`\n✅ ${toFix.length} slug(s) mis à jour.`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
