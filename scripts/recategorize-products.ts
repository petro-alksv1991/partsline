/**
 * Recatégorisation ciblée — 7 produits mal rangés identifiés lors de l'audit.
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<url> npx tsx scripts/recategorize-products.ts
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<url> npx tsx scripts/recategorize-products.ts --apply
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });
const DRY_RUN = !process.argv.includes('--apply');

// Slug → ID sera résolu dynamiquement depuis la DB
const FIXES: Array<{ productId: number; targetSlug: string; reason: string }> = [
  { productId: 885,  targetSlug: 'filtres-huiles',                    reason: 'Filtre à huile rangé dans filtres-carburant' },
  { productId: 164,  targetSlug: 'tmoin-d-usure-plaquette-de-frein',  reason: 'Témoin d\'usure rangé dans capteur-abs' },
  { productId: 4763, targetSlug: 'filtre-d-habitacle',                reason: 'Filtre d\'habitacle rangé dans filtres-carburant' },
  { productId: 2466, targetSlug: 'filtres-air',                       reason: 'Filtre à Air rangé dans filtre-d-habitacle' },
  { productId: 2819, targetSlug: 'filtres-air',                       reason: 'Filtre à Air rangé dans filtre-d-habitacle' },
  { productId: 3299, targetSlug: 'filtres-air',                       reason: 'Filtre à Air rangé dans filtre-d-habitacle' },
];

async function main() {
  // Résoudre les slugs → IDs
  const slugs = [...new Set(FIXES.map(f => f.targetSlug))];
  const cats  = await prisma.category.findMany({ where: { slug: { in: slugs } }, select: { id: true, slug: true, name: true } });
  const catBySlug = new Map(cats.map(c => [c.slug, c]));

  // Vérifier que tous les slugs cibles existent
  for (const slug of slugs) {
    if (!catBySlug.has(slug)) {
      console.error(`❌ Catégorie introuvable pour slug="${slug}"`);
      process.exit(1);
    }
  }

  // Charger les produits concernés avec leur catégorie actuelle
  const products = await prisma.product.findMany({
    where:  { id: { in: FIXES.map(f => f.productId) } },
    select: { id: true, title: true, categoryId: true, category: { select: { name: true, slug: true } } },
  });
  const productById = new Map(products.map(p => [p.id, p]));

  console.log(`\n${DRY_RUN ? '[DRY-RUN] ' : ''}Recatégorisation — ${FIXES.length} produits :\n`);

  for (const fix of FIXES) {
    const p   = productById.get(fix.productId);
    const cat = catBySlug.get(fix.targetSlug)!;
    if (!p) { console.log(`  ⚠️  [id=${fix.productId}] Produit introuvable`); continue; }

    console.log(`  [id=${p.id}] "${p.title?.slice(0, 60)}"`);
    console.log(`    Raison  : ${fix.reason}`);
    console.log(`    AVANT   : catId=${p.categoryId} "${p.category?.name}" (${p.category?.slug})`);
    console.log(`    APRÈS   : catId=${cat.id}       "${cat.name}" (${cat.slug})\n`);
  }

  if (DRY_RUN) { console.log('→ Mode dry-run. Relancez avec --apply pour appliquer.'); return; }

  for (const fix of FIXES) {
    const cat = catBySlug.get(fix.targetSlug)!;
    await prisma.product.update({ where: { id: fix.productId }, data: { categoryId: cat.id } });
    console.log(`  ✅ [id=${fix.productId}] → catId=${cat.id} (${cat.slug})`);
  }
  console.log(`\n✅ ${FIXES.length} produit(s) recatégorisés.`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
