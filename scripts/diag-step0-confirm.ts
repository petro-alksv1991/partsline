/**
 * Step 0 — Підтвердження діагнозу перед фіксами (тільки читання).
 *
 *   Bug 2 — під яким nodeId (100034 «Freins de stationnement» vs 100635
 *           «Levier/câble/tirette») реально лежить câble de frein à main
 *           (BOSCH 1 987 482 032, LINEX 27.01.86) для kType 32870.
 *   Bug 1 — чи є в каталозі DB товар у категорії kit-de-vidange-...-transmission
 *           зі стоком, чиї refs ∈ 35 артикулів TecDoc → gap чи matching-баг.
 *   'P' vs 'V' — чи повертає linkageTargetType='P' (як у route.ts) дерево VW
 *           (kType 106635/59067) для виправлених nodeId courroie-de-distribution.
 *
 * Запуск: npx tsx scripts/diag-step0-confirm.ts 2>&1 | tee /tmp/step0.txt
 */

import * as dotenv from 'dotenv';
dotenv.config();
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle } from '../lib/tecdoc';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize } from '../lib/oem-match';

const isLocal = (process.env.DATABASE_URL ?? '').includes('localhost');
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) });
const prisma  = new PrismaClient({ adapter });

// Чи присутній бодай один із шуканих refs серед articleNumber|oemNumbers вузла.
function articlesContain(
  articles: { articleNumber: string; mfrName: string; oemNumbers: { articleNumber: string }[] }[],
  targets: string[],
): { hit: boolean; matches: string[] } {
  const want = new Set(targets.map(normalize));
  const matches: string[] = [];
  for (const a of articles) {
    if (want.has(normalize(a.articleNumber))) matches.push(`${a.mfrName} ${a.articleNumber} [articleNumber]`);
    for (const o of a.oemNumbers) if (want.has(normalize(o.articleNumber))) { matches.push(`${a.mfrName} ${a.articleNumber} [oem ${o.articleNumber}]`); break; }
  }
  return { hit: matches.length > 0, matches };
}

async function main() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('STEP 0 — CONFIRMATIONS (read-only)');
  console.log('═══════════════════════════════════════════════════════════════');

  // ── BUG 2 — câble frein à main sous quel node ? ──────────────────────────────
  console.log('\n── BUG 2 — kType 32870 — node 100034 vs 100635 ──');
  // Câble products confirmés по step D (recherche OE 9064202085) :
  const CABLE_REFS = ['1987482032', '270186', 'K13406', '2437273800.2', '37272', '8AS355666351'];
  for (const node of [100034, 100635]) {
    const r = await getArticlesByVehicle({ kTypeNumber: 32870, assemblyGroupNodeIds: [node], linkageTargetType: 'P', perPage: 500 });
    const c = articlesContain(r.articles, CABLE_REFS);
    console.log(`  node ${node}: total=${r.totalMatchingArticles} | câble présent=${c.hit}`);
    for (const m of c.matches.slice(0, 8)) console.log(`     → ${m}`);
  }

  // ── 'P' vs 'V' — dérive VW pour courroie-de-distribution ─────────────────────
  console.log('\n── linkageTargetType P — VW (fix bugs 3/4) ──');
  for (const [label, kt] of [['Passat B8', 106635], ['Golf VII', 59067]] as const) {
    const fixed = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: [100085, 100453], linkageTargetType: 'P', perPage: 1000 });
    const figeP = await getArticlesByVehicle({ kTypeNumber: kt, assemblyGroupNodeIds: [100411], linkageTargetType: 'P', perPage: 1000 });
    console.log(`  ${label} (kType ${kt}): figé [100411] P=${figeP.totalMatchingArticles} | fix [100085,100453] P=${fixed.totalMatchingArticles}`);
  }

  // ── BUG 1 — gap catalogue ? (DB probe, dégrade si local non seedé) ────────────
  console.log('\n── BUG 1 — kit-de-vidange-...-transmission — gap catalogue ? ──');
  const SUB = 'kit-de-vidange-d-huile-pour-transmission-automatique';
  try {
    const cat = await prisma.category.findFirst({ where: { slug: SUB }, select: { id: true, name: true } });
    if (!cat) { console.log(`  ⚠ catégorie "${SUB}" absente de cette DB (${isLocal ? 'locale' : 'distante'}) — probe impossible ici.`); }
    else {
      const inStock = await prisma.product.findMany({
        where: { AND: [{ category: { slug: SUB } }, { isActive: true }, { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] }] },
        select: { id: true, sku: true, code: true, crossCode: true, title: true },
      });
      const r = await getArticlesByVehicle({ kTypeNumber: 32870, assemblyGroupNodeIds: [103475, 706914], linkageTargetType: 'P', perPage: 1000 });
      const oemSet = buildOemSet(r.articles);
      const matched = inStock.filter(p => matchAndScoreOemSet(p, oemSet) >= 0);
      console.log(`  catégorie id=${cat.id} | produits en stock=${inStock.length} | articles TecDoc=${r.totalMatchingArticles} | oemSet=${oemSet.size}`);
      console.log(`  produits dont refs ∈ oemSet (devraient s'afficher)=${matched.length}`);
      for (const p of matched.slice(0, 10)) console.log(`     ✓ ${p.title} (refs: ${getRefs(p).slice(0, 4).join(', ')})`);
      if (inStock.length === 0) console.log('  → GAP CATALOGUE: aucun produit en stock dans cette catégorie (cf. mémoire 172 gaps).');
      else if (matched.length === 0) console.log('  → MATCHING NUL: stock présent mais aucun ref n\'intersecte TecDoc → gap cross-ref OEM.');
    }
  } catch (e) {
    console.log(`  ⚠ DB probe échouée (${isLocal ? 'locale' : 'distante'}): ${e instanceof Error ? e.message : e}`);
  }

  await prisma.$disconnect();
  console.log('\n═══ STEP 0 TERMINÉ ═══');
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
