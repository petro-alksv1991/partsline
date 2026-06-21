/**
 * Diagnostic Root Cause B — OEM mismatch pour 3 catégories
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod> TECDOC_API_KEY=<k> TECDOC_PROVIDER_ID=25902 \
 *   npx tsx scripts/diag-rootcause-b.ts
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle } from '../lib/tecdoc';
import { getRefs, normalize } from '../lib/oem-match';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } }),
});

// Normalisation identique à oem-match.ts
function norm(s: string) { return normalize(s); }

// Parse le crossCode brut en lignes (format "MARQUE:\tREF\n...")
function parseCrossCode(raw: string | null): Array<{ brand: string; ref: string; raw: string }> {
  if (!raw) return [];
  return raw.split(/[\r\n]+/).map(l => l.trim()).filter(Boolean).map(line => {
    const m = line.match(/^([^:]+):\s*(.+)$/);
    return m ? { brand: m[1].trim(), ref: m[2].trim(), raw: line } : { brand: '?', ref: line, raw: line };
  });
}

interface Product {
  id: number; title: string; code: string | null; sku: string | null; crossCode: string | null;
  quantityStock: number; quantityStore: number;
}

// ─────────────────────────────────────────────────────────────────────────────

async function diagCategory(opts: {
  slug: string;
  kType: number;
  plate: string;
  nodeIds: number[];
  sampleSize: number;
}) {
  const { slug, kType, plate, nodeIds, sampleSize } = opts;

  console.log(`\n${'═'.repeat(70)}`);
  console.log(`Catégorie : ${slug}`);
  console.log(`Véhicule  : ${plate} (kType=${kType})`);
  console.log(`nodeIds   : [${nodeIds.join(', ')}]`);
  console.log('─'.repeat(70));

  // 1. Produits DB en stock
  const cat = await prisma.category.findFirst({ where: { slug }, select: { id: true } });
  if (!cat) { console.log('  ❌ Catégorie introuvable en DB'); return; }

  const allProds = await prisma.product.findMany({
    where: { categoryId: cat.id, isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, title: true, code: true, sku: true, crossCode: true, quantityStock: true, quantityStore: true },
  });
  console.log(`Produits actifs en stock : ${allProds.length} — échantillon ${sampleSize}`);

  // Prend les N premiers avec du crossCode non-vide (plus utiles pour le diagnostic)
  const sample: Product[] = allProds
    .filter(p => p.crossCode && p.crossCode.trim().length > 0)
    .slice(0, sampleSize);
  if (sample.length < sampleSize) {
    // compléter avec ceux sans crossCode
    const rest = allProds.filter(p => !p.crossCode || !p.crossCode.trim()).slice(0, sampleSize - sample.length);
    sample.push(...rest);
  }

  // 2. Articles TecDoc pour ce kType+nodeIds
  const tecResult = await getArticlesByVehicle({
    kTypeNumber: kType, assemblyGroupNodeIds: nodeIds,
    articleCountry: 'FR', lang: 'fr', page: 1, perPage: 100,
  }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));

  console.log(`TecDoc : ${tecResult.totalMatchingArticles} articles totaux, ${tecResult.articles.length} fetchés`);

  // Construire un Set de toutes les refs OEM TecDoc normalisées + mapping ref→article
  const tecOemMap = new Map<string, { mfr: string; artNo: string; desc: string }>();
  for (const a of tecResult.articles) {
    for (const o of a.oemNumbers) {
      const n = norm(o.articleNumber);
      if (!tecOemMap.has(n)) tecOemMap.set(n, { mfr: a.mfrName, artNo: a.articleNumber, desc: a.genericArticleDescription });
    }
  }
  console.log(`TecDoc OEM refs normalisées dans le set : ${tecOemMap.size}`);

  // 3. Analyse produit par produit
  let globalMatchCount = 0;

  for (const p of sample) {
    const lines = parseCrossCode(p.crossCode);
    const refsFromGetRefs = getRefs(p).map(r => ({ raw: r, norm: norm(r) }));

    console.log(`\n  ── Produit id=${p.id} [${p.code ?? p.sku}] "${p.title.slice(0, 60)}" (stock=${p.quantityStock}+${p.quantityStore})`);

    if (lines.length === 0) {
      console.log('     crossCode : (vide)');
      console.log('     Conclusion : aucune ref disponible pour le matching → pas de match possible');
      continue;
    }

    // Affichage du crossCode brut (limité à 15 lignes)
    console.log(`     crossCode brut (${lines.length} entrées) :`);
    for (const l of lines.slice(0, 15)) console.log(`       ${l.brand.padEnd(16)} ${l.ref}`);
    if (lines.length > 15) console.log(`       … et ${lines.length - 15} autres`);

    // Analyse des marques présentes
    const brands = [...new Set(lines.map(l => l.brand.toUpperCase()))].join(', ');
    console.log(`     Marques : ${brands}`);

    // Détecte si refs plausibles pour W204/W205 Mercedes (commencent par A/B + 9-13 chiffres)
    const mercedesRefs = lines.filter(l => /^[AB]\s*\d{9,13}/.test(l.ref.trim()) || /^\d{9,13}$/.test(l.ref.replace(/\s/g, '')));
    const mfrBrandMb   = lines.filter(l => /MERCEDES|BENZ|MB|A20|A21|A22|A00|A01|A00|906\d{6}/.test(l.ref.trim().toUpperCase()));
    console.log(`     Refs type Mercedes (format A/B + num) : ${mercedesRefs.length}`);

    // Cherche des matchs dans le set TecDoc
    const matches: Array<{ dbRef: string; dbBrand: string; tecDesc: string; tecMfr: string; tecArtNo: string }> = [];
    for (const r of refsFromGetRefs) {
      const hit = tecOemMap.get(r.norm);
      if (hit) matches.push({ dbRef: r.raw, dbBrand: '?', tecDesc: hit.desc, tecMfr: hit.mfr, tecArtNo: hit.artNo });
    }
    // Aussi recherche par sous-chaîne (partial) pour les refs avec espaces ou tirets
    const partialMatches: Array<{ dbRef: string; tecRef: string; tecDesc: string }> = [];
    for (const r of refsFromGetRefs) {
      for (const [tecNorm, tecArt] of tecOemMap.entries()) {
        if (r.norm.length >= 6 && tecNorm.includes(r.norm) && !matches.some(m => m.dbRef === r.raw)) {
          partialMatches.push({ dbRef: r.raw, tecRef: tecNorm, tecDesc: tecArt.desc });
          break;
        }
      }
    }

    globalMatchCount += matches.length;

    if (matches.length > 0) {
      console.log(`     ✅ MATCH EXACT (${matches.length}) :`);
      for (const m of matches.slice(0, 5)) console.log(`       DB "${m.dbRef}" = TecDoc ${m.tecMfr} ${m.tecArtNo} (${m.tecDesc})`);
    } else if (partialMatches.length > 0) {
      console.log(`     ⚠️  MATCH PARTIEL (${partialMatches.length}) :`);
      for (const m of partialMatches.slice(0, 3)) console.log(`       DB "${m.dbRef}" ~ TecDoc "${m.tecRef}" (${m.tecDesc})`);
    } else {
      console.log(`     ❌ AUCUN MATCH (exact ou partiel)`);
      // Montre quelques refs TecDoc pour comparaison manuelle
      const tecSample = [...tecOemMap.entries()].slice(0, 5);
      console.log(`     TecDoc refs exemples : ${tecSample.map(([n]) => n).join(', ')}`);
      // Montre les refs DB normalisées pour voir leur format
      console.log(`     DB refs normalisées  : ${refsFromGetRefs.slice(0, 8).map(r => r.norm).join(', ')}`);
    }
  }

  console.log(`\n  → TOTAL MATCHS sur échantillon ${sample.length} produits : ${globalMatchCount}`);
  if (globalMatchCount === 0) {
    // Échantillon de refs TecDoc pour comparaison manuelle globale
    const tecAll = [...tecOemMap.entries()];
    console.log(`  → Exemples OEM TecDoc (10 premiers) :`);
    for (const [n, v] of tecAll.slice(0, 10)) console.log(`    ${n.padEnd(20)} (${v.mfr} ${v.artNo} — ${v.desc})`);
    // Echantillon refs DB complètes
    const allDbRefs = allProds.flatMap(p => getRefs(p).map(r => norm(r))).filter((r, i, a) => r.length >= 6 && a.indexOf(r) === i);
    console.log(`  → Exemples OEM DB normalisées (10 premiers) :`);
    for (const r of allDbRefs.slice(0, 10)) console.log(`    ${r}`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────

async function main() {
  console.log('╔' + '═'.repeat(68) + '╗');
  console.log('║  Root Cause B — Diagnostic OEM mismatch (3 catégories)        ║');
  console.log('╚' + '═'.repeat(68) + '╝');

  // 1. composants-de-direction — DR-860-EY (C S205, kType=108006)
  //    nodeId résolu via keyword : grand array (48 nodeIds) → totalTecDoc=175, oemSetSize=702
  //    Pour récupérer les bons nodeIds du script de validation :
  const catDir = await prisma.category.findFirst({ where: { slug: 'composants-de-direction' }, select: { id: true } });
  console.log(`\nComposants-de-direction categoryId = ${catDir?.id}`);
  // Les nodeIds pour DR-860-EY étaient : [100630,100041,...,100199,100012,...] (keyword fallback = large)
  // On reuse les vrais nodeIds du rapport : oemSetSize=702 pour kType=108006
  // Le fallback keyword pour "composants de direction" matchait un keyword "direction"
  // qui retourne les groupes avec keyScore ≥ 0.5 (très large)
  // Pour le diagnostic on utilise le même nodeId array qu'en prod (keyword result)
  // Cependant pour une analyse lisible, on va utiliser le nodeId "Direction" = 100012
  // qui est le plus ciblé
  await diagCategory({
    slug: 'composants-de-direction',
    kType: 108006,
    plate: 'DR-860-EY',
    nodeIds: [100012, 100199, 100594], // Crémaillère/pompe + Direction + Pièces transmission direction
    sampleSize: 5,
  });

  // 2. disques-de-frein — DR-860-EY (nodeId=100032 d'après rapport)
  await diagCategory({
    slug: 'disques-de-frein',
    kType: 108006,
    plate: 'DR-860-EY',
    nodeIds: [100032],
    sampleSize: 3,
  });

  // 3. support-moteur — DR-860-EY (nodeId=100538 d'après rapport)
  await diagCategory({
    slug: 'support-moteur',
    kType: 108006,
    plate: 'DR-860-EY',
    nodeIds: [100538],
    sampleSize: 3,
  });

  await prisma.$disconnect();
}

main().catch(console.error);
