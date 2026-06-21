/**
 * Diagnostic ciblé : FEBI 100472 dans filtres-carburant pour EL-443-MM (kType=119579)
 *
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod_url> npx tsx scripts/diag-febi-100472.ts
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle } from '../lib/tecdoc';
import { buildOemSet, matchAndScoreOemSet } from '../lib/oem-match';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } }),
});

const KTYPE_EL = 119579;
const ENGINE_PREFIX = '651';

async function main() {
  console.log('\n══ Diagnostic FEBI 100472 — EL-443-MM (kType=119579) + filtres-carburant ══\n');

  // 1. Cherche le produit par sku='100472' (tous statuts, toutes catégories)
  const bySku = await prisma.product.findMany({
    where: { sku: '100472' },
    select: { id: true, title: true, sku: true, code: true, categoryId: true, category: { select: { slug: true } }, quantityStock: true, quantityStore: true, isActive: true },
  });
  console.log(`[A] Produits avec sku='100472' : ${bySku.length}`);
  for (const p of bySku) {
    console.log(`    id=${p.id} | title="${p.title}" | cat=${p.category?.slug} (id=${p.categoryId}) | stock=${p.quantityStock} | store=${p.quantityStore} | active=${p.isActive}`);
  }

  // 2. Cherche par code='100472'
  const byCode = await prisma.product.findMany({
    where: { code: { equals: '100472', mode: 'insensitive' } },
    select: { id: true, title: true, sku: true, code: true, categoryId: true, category: { select: { slug: true } }, quantityStock: true, quantityStore: true, isActive: true },
  });
  console.log(`\n[B] Produits avec code='100472' (case-insensitive) : ${byCode.length}`);
  for (const p of byCode) {
    console.log(`    id=${p.id} | title="${p.title}" | cat=${p.category?.slug} | stock=${p.quantityStock} | store=${p.quantityStore} | active=${p.isActive}`);
  }

  // 3. Cherche dans title/crossCode
  const byTitle = await prisma.product.findMany({
    where: { title: { contains: '100472' } },
    select: { id: true, title: true, sku: true, code: true, categoryId: true, category: { select: { slug: true } }, quantityStock: true, quantityStore: true },
    take: 10,
  });
  console.log(`\n[C] Produits avec title contenant '100472' : ${byTitle.length}`);
  for (const p of byTitle) console.log(`    id=${p.id} | "${p.title}" | cat=${p.category?.slug} | stock=${p.quantityStock}`);

  // 4. Liste tous les produits filtres-carburant avec stock
  const catFC = await prisma.category.findFirst({ where: { slug: 'filtres-carburant' }, select: { id: true } });
  if (!catFC) { console.log('\n[D] Catégorie filtres-carburant introuvable'); return; }

  const fcProds = await prisma.product.findMany({
    where: {
      categoryId: catFC.id,
      isActive: true,
      OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
    },
    select: { id: true, title: true, sku: true, code: true, crossCode: true, quantityStock: true, quantityStore: true },
  });
  console.log(`\n[D] Produits filtres-carburant avec stock (id=${catFC.id}) : ${fcProds.length}`);
  for (const p of fcProds) {
    const ccs = (p.crossCode ?? '').split(/[\r\n]+/).filter(Boolean).slice(0, 3).join(' | ');
    console.log(`    [sku=${p.sku ?? 'null'} code=${p.code ?? 'null'}] "${p.title}" | stock=${p.quantityStock}+${p.quantityStore} | crossCode: ${ccs}`);
  }

  // 5. Re-simule le scoring pour ces produits sur EL-443-MM
  console.log(`\n[E] Simulation scoring EL-443-MM (kType=${KTYPE_EL}, enginePrefix="${ENGINE_PREFIX}")`);
  const ar = await getArticlesByVehicle({
    kTypeNumber: KTYPE_EL,
    assemblyGroupNodeIds: [100261],
    articleCountry: 'FR',
    lang: 'fr',
    page: 1,
    perPage: 100,
  }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));

  console.log(`    TecDoc articles: ${ar.articles.length} / total=${ar.totalMatchingArticles}`);
  const oemSet = buildOemSet(ar.articles);
  console.log(`    oemSet size: ${oemSet.size}`);

  const scored = fcProds
    .map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, ENGINE_PREFIX) }))
    .sort((a, b) => b.score - a.score);

  console.log(`\n    Résultats scorés :`);
  for (const s of scored) {
    const label = s.score >= 1 ? '✅ AFFICHÉ' : s.score === 0 ? '⛔ FILTRÉ (moteur incompatible)' : '❌ AUCUN MATCH';
    console.log(`    [score=${s.score}] ${label} — sku=${s.p.sku ?? 'null'} code=${s.p.code ?? 'null'} "${s.p.title}"`);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
