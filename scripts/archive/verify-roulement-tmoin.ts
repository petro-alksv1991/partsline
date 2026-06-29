/**
 * Vérification avant application des 2 améliorations Groupe B :
 *   A) roulement-de-roue-et-moyeu-de-roue : impact ajout nodeId 100579
 *   B) tmoin-d-usure-plaquette-de-frein : nature des 9 produits + impact changement nodeId
 *
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/verify-roulement-tmoin.ts
 */
import * as dotenv from 'dotenv';
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

import { getArticlesByVehicle } from '../lib/tecdoc';
import { buildOemSet, getRefs, matchAndScoreOemSet, normalize } from '../lib/oem-match';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
const prisma = new PrismaClient({ adapter });

const KTYPES = [
  { kt: 108006, label: 'C-Class T-Model S205' },
  { kt: 119579, label: 'Sprinter 219 CDI' },
  { kt:  32161, label: 'E-Class W212' },
  { kt:  30942, label: 'Sprinter 210 CDI' },
];

// ── Helper : compte combien de produits d'une liste sont visibles avec un ensemble de nodeIds ──
async function countVisible(
  products: Array<{ sku: string; title: string; code: string; crossCode: string }>,
  nodeIds: number[],
  kt: number,
): Promise<{ visible: string[]; hidden: string[] }> {
  const articlesResult = await getArticlesByVehicle({
    kTypeNumber: kt,
    assemblyGroupNodeIds: nodeIds,
    articleCountry: 'FR',
    lang: 'fr',
  });

  const oemSet = buildOemSet(articlesResult.articles);

  const visible: string[] = [];
  const hidden:  string[] = [];

  for (const p of products) {
    const refs = getRefs(p);
    const score = matchAndScoreOemSet(refs as any, oemSet);
    if (score >= 1) visible.push(p.sku);
    else hidden.push(p.sku);
  }

  return { visible, hidden };
}

async function main() {
  // ── Récupère les produits des 2 catégories depuis la DB prod ──────────────
  const [roulements, temoins] = await Promise.all([
    prisma.product.findMany({
      where: {
        isActive:      true,
        quantityStock: { gt: 0 },
        category:      { slug: 'roulement-de-roue-et-moyeu-de-roue' },
      },
      select: { sku: true, title: true, code: true, crossCode: true },
    }),
    prisma.product.findMany({
      where: {
        isActive:      true,
        quantityStock: { gt: 0 },
        category:      { slug: 'tmoin-d-usure-plaquette-de-frein' },
      },
      select: { sku: true, title: true, code: true, crossCode: true },
    }),
  ]);
  await prisma.$disconnect();

  // ════════════════════════════════════════════════════════════════════════════
  // A) ROULEMENT-DE-ROUE-ET-MOYEU-DE-ROUE
  // ════════════════════════════════════════════════════════════════════════════
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('A) roulement-de-roue-et-moyeu-de-roue');
  console.log(`   ${roulements.length} produits actifs en stock`);
  console.log('   Avant : nodeIds=[100578]  ("Moyeu de roue")');
  console.log('   Après : nodeIds=[100578, 100579]  (+ "Roulement de roue")');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  // Liste les produits
  for (const p of roulements) {
    console.log(`  SKU=${p.sku}  "${(p.title ?? '').slice(0,70)}"`);
  }

  console.log('\n── Impact par kType ─────────────────────────────────────────────────');
  for (const { kt, label } of KTYPES) {
    const before = await countVisible(roulements as any, [100578], kt);
    const after  = await countVisible(roulements as any, [100578, 100579], kt);

    const gained  = after.visible.filter(s => !before.visible.includes(s));
    const lost    = before.visible.filter(s => !after.visible.includes(s));
    const stable  = before.visible.filter(s => after.visible.includes(s));

    console.log(`\n  kType=${kt} (${label}) :`);
    console.log(`    Avant  : ${before.visible.length}/${roulements.length} visibles — [${before.visible.join(',')}]`);
    console.log(`    Après  : ${after.visible.length}/${roulements.length} visibles — [${after.visible.join(',')}]`);
    if (gained.length > 0) console.log(`    ✓ GAIN     : ${gained.join(', ')} (nouveaux visibles)`);
    if (lost.length > 0)   console.log(`    ✗ PERTE    : ${lost.join(', ')} ← RÉGRESSION !`);
    if (gained.length === 0 && lost.length === 0) console.log(`    = Inchangé (${stable.length} stables)`);
  }

  // ════════════════════════════════════════════════════════════════════════════
  // B) TMOIN-D-USURE-PLAQUETTE-DE-FREIN
  // ════════════════════════════════════════════════════════════════════════════
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('B) tmoin-d-usure-plaquette-de-frein');
  console.log(`   ${temoins.length} produits actifs en stock`);
  console.log('══════════════════════════════════════════════════════════════════════\n');

  // Inspecte les titres pour déterminer la nature
  console.log('── Titres + codes (inspection nature produit) ────────────────────────');
  const TEMOIN_KEYWORDS  = ['témoin', 'temoin', 'usure', 'indicator', 'warning', 'wear', 'warnkontakt', 'sensor'];
  const PLAQUETTE_KEYWORDS = ['plaquette', 'brake pad', 'bremsbelag'];
  for (const p of temoins) {
    const titleLow  = (p.title ?? '').toLowerCase();
    const isTemoin  = TEMOIN_KEYWORDS.some(kw => titleLow.includes(kw));
    const isPlaq    = PLAQUETTE_KEYWORDS.some(kw => titleLow.includes(kw));
    const nature    = isTemoin && !isPlaq ? '→ TÉMOIN PUR'
                    : isPlaq && !isTemoin  ? '→ PLAQUETTE'
                    : isTemoin && isPlaq   ? '→ AMBIGU (témoin+plaquette)'
                    :                       '→ INDÉTERMINÉ';
    console.log(`\n  SKU=${p.sku}  ${nature}`);
    console.log(`    Title: "${(p.title ?? '').slice(0,90)}"`);
    console.log(`    Code : ${p.code ?? '—'}`);
  }

  console.log('\n── Impact par nodeId/kType ───────────────────────────────────────────');
  console.log('   Option A = [100030] "Plaquette de frein" (actuel)');
  console.log('   Option B = [100631] "Témoin d\'usure" (candidat)');
  console.log('   Option C = [100030, 100631] les deux (safe fallback)\n');

  for (const { kt, label } of KTYPES) {
    const optA = await countVisible(temoins as any, [100030], kt);
    const optB = await countVisible(temoins as any, [100631], kt);
    const optC = await countVisible(temoins as any, [100030, 100631], kt);

    const lostByB  = optA.visible.filter(s => !optB.visible.includes(s));
    const gainedByB = optB.visible.filter(s => !optA.visible.includes(s));

    console.log(`  kType=${kt} (${label}) :`);
    console.log(`    A [100030]       : ${optA.visible.length}/${temoins.length} visibles — [${optA.visible.join(',')}]`);
    console.log(`    B [100631]       : ${optB.visible.length}/${temoins.length} visibles — [${optB.visible.join(',')}]`);
    console.log(`    C [100030+100631]: ${optC.visible.length}/${temoins.length} visibles — [${optC.visible.join(',')}]`);
    if (lostByB.length > 0)   console.log(`    ⚠️  B perdrait    : ${lostByB.join(', ')}`);
    if (gainedByB.length > 0) console.log(`    ✓  B gagnerait   : ${gainedByB.join(', ')}`);
    console.log();
  }
}

main().catch(e => { console.error(e); process.exit(1); });
