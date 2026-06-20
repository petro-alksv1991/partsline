/**
 * Audit de compatibilité — Compresseurs de climatisation vs Sprinter B906 210 CDI
 *
 * Pour chaque produit en stock dans la catégorie "compresseur-de-climatisation",
 * ce script répond à la question : "est-ce vraiment compatible avec ce véhicule ?"
 *
 * Méthode :
 *  1. DB → tous les produits de la catégorie (avec leur crossCode complet)
 *  2. TecDoc → oemSet réel pour kType 30942 + nodeId 100391 "Compresseur/composants"
 *  3. Pour chaque produit : quelle ref a matchée ? est-ce une ref OEM Mercedes ?
 *  4. Verdict : CONFIRMÉ / CROSS-REF GÉNÉRIQUE / AUCUN MATCH
 *
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 \
 *   DATABASE_URL=<prod_url> \
 *   TECDOC_API_KEY=<key> \
 *   TECDOC_PROVIDER_ID=<id> \
 *   npx tsx scripts/audit-compresseurs-sprinter.ts
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getRefs, normalize, buildOemSet, extractEngineCode } from '../lib/oem-match';
import { getArticlesByVehicle } from '../lib/tecdoc';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

// ─── Constantes du véhicule ───────────────────────────────────────────────────
const KTYPE           = 30942;           // Sprinter B906 210 CDI
const NODE_COMPRESSOR = 100391;          // TecDoc "Compresseur/composants"
const ENGINE_PREFIX   = '651';           // OM651

// Refs OEM Mercedes officielles pour le compresseur de ce moteur
const MB_OEM_REFS = new Set([
  '0032309011', 'A0032309011', '32309011',
  '0022305211', 'A0022305211',            // variantes possibles Sprinter/Vito
]);

// Marques OEM "concurrentes" — une ref qui commence par ces préfixes dans un produit
// n'est PAS une ref Mercedes → cross-ref générique au mieux, faux positif au pire
const NON_MB_OEM_BRANDS = ['AUDI:', 'VW:', 'VOLKSWAGEN:', 'BMW:', 'PEUGEOT:', 'RENAULT:', 'OPEL:'];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normRef(r: string) { return normalize(r); }

function detectNonMbBrand(crossCode: string | null): string[] {
  if (!crossCode) return [];
  return NON_MB_OEM_BRANDS.filter(b => crossCode.includes(b));
}

function pad(s: string, len: number) { return s.padEnd(len).slice(0, len); }

// ─── Main ──────────────────────────────────────────────────────────────────────

async function main() {
  // 1. Produits DB dans la catégorie
  const cat = await prisma.category.findFirst({ where: { slug: 'compresseur-de-climatisation' }, select: { id: true } });
  if (!cat) { console.error('Catégorie compresseur-de-climatisation introuvable'); return; }

  const products = await prisma.product.findMany({
    where: {
      categoryId: cat.id,
      OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
    },
    select: { id: true, title: true, sku: true, code: true, crossCode: true },
    orderBy: { sku: 'asc' },
  });

  console.log(`\n${products.length} produits en stock — catégorie compresseur-de-climatisation`);

  // 2. OEM set TecDoc pour kType 30942 + nodeId 100391
  console.log(`\nAppel TecDoc : kType=${KTYPE}, nodeId=${NODE_COMPRESSOR}…`);
  const articlesResult = await getArticlesByVehicle({
    kTypeNumber:          KTYPE,
    assemblyGroupNodeIds: NODE_COMPRESSOR,
    articleCountry:       'FR',
    lang:                 'fr',
    page:                 1,
    perPage:              100,
  });

  const oemSet = buildOemSet(articlesResult.articles);
  console.log(`→ ${articlesResult.articles.length} articles TecDoc (sur ${articlesResult.totalMatchingArticles} total)`);
  console.log(`→ ${oemSet.size} refs OEM dans l'oemSet`);

  // Refs Mercedes connues présentes dans l'oemSet ?
  console.log('\n─── Refs OEM Mercedes officielles dans l\'oemSet TecDoc ─────────────────');
  for (const ref of MB_OEM_REFS) {
    const inSet = oemSet.has(ref);
    console.log(`  ${inSet ? '✅' : '❌'} ${ref}`);
  }

  // Articles TecDoc retournés (liste complète des refs clés)
  console.log('\n─── Articles TecDoc retournés (refs OEM et moteur) ──────────────────────');
  for (const art of articlesResult.articles.slice(0, 30)) {
    const engineOems = art.oemNumbers
      .map(o => normalize(o.articleNumber))
      .filter(n => extractEngineCode(n) === ENGINE_PREFIX);
    const mbOems = art.oemNumbers
      .map(o => normalize(o.articleNumber))
      .filter(n => MB_OEM_REFS.has(n));
    if (mbOems.length > 0 || engineOems.length > 0) {
      console.log(`  [${art.mfrName}] ${art.articleNumber}`);
      if (mbOems.length)   console.log(`    OEM MB     : ${mbOems.join(', ')}`);
      if (engineOems.length) console.log(`    OEM moteur : ${engineOems.join(', ')}`);
    }
  }

  // 3. Verdict par produit
  console.log('\n═══════════════════════════════════════════════════════════════════════════');
  console.log('VERDICT PAR PRODUIT');
  console.log('═══════════════════════════════════════════════════════════════════════════\n');

  for (const p of products) {
    const refs    = getRefs(p);
    const normRefs = refs.map(r => normRef(r));

    // Quelle(s) ref(s) matchent dans l'oemSet ?
    const matchedRefs = normRefs.filter(n => oemSet.has(n));

    // Parmi les refs matchées : lesquelles sont des OEM Mercedes officiels ?
    const mbMatches = matchedRefs.filter(n => MB_OEM_REFS.has(n));

    // Y a-t-il des refs OEM de marques concurrentes dans le crossCode ?
    const foreignBrands = detectNonMbBrand(p.crossCode);

    // Est-ce que des refs moteur (A651xxx) matchent ?
    const engineMatches = matchedRefs.filter(n => extractEngineCode(n) === ENGINE_PREFIX);

    // Verdict
    let verdict: string;
    let icon: string;
    if (mbMatches.length > 0) {
      icon    = '✅';
      verdict = 'CONFIRMÉ — ref OEM Mercedes dans l\'oemSet';
    } else if (engineMatches.length > 0) {
      icon    = '✅';
      verdict = 'CONFIRMÉ — ref moteur OM651 dans l\'oemSet';
    } else if (matchedRefs.length > 0 && foreignBrands.length === 0) {
      icon    = '🟡';
      verdict = 'CROSS-REF GÉNÉRIQUE — match via ref non-spécifique (DENSO/Sanden…)';
    } else if (matchedRefs.length > 0 && foreignBrands.length > 0) {
      icon    = '⚠️ ';
      verdict = `AMBIGU — match via ref générique, MAIS crossCode contient refs ${foreignBrands.join(', ')}`;
    } else {
      icon    = '❌';
      verdict = 'AUCUN MATCH TecDoc';
    }

    console.log(`${icon} [SKU ${pad(p.sku ?? '?', 10)}] ${(p.title ?? '').trim().slice(0, 55)}`);
    console.log(`   Verdict : ${verdict}`);
    if (matchedRefs.length > 0) {
      console.log(`   Refs matchées : ${matchedRefs.slice(0, 5).join(', ')}${matchedRefs.length > 5 ? ` … (${matchedRefs.length} total)` : ''}`);
    }
    if (foreignBrands.length > 0) {
      console.log(`   Marques OEM étrangères détectées : ${foreignBrands.join(', ')}`);
    }
    console.log();
  }

  // 4. Résumé
  let confirmed = 0, generic = 0, ambiguous = 0, noMatch = 0;
  for (const p of products) {
    const refs        = getRefs(p).map(r => normRef(r));
    const matched     = refs.filter(n => oemSet.has(n));
    const mbM         = matched.filter(n => MB_OEM_REFS.has(n));
    const engM        = matched.filter(n => extractEngineCode(n) === ENGINE_PREFIX);
    const foreign     = detectNonMbBrand(p.crossCode);

    if (mbM.length > 0 || engM.length > 0) confirmed++;
    else if (matched.length > 0 && foreign.length > 0) ambiguous++;
    else if (matched.length > 0) generic++;
    else noMatch++;
  }

  console.log('─── Résumé ──────────────────────────────────────────────────────────────');
  console.log(`  ✅  Confirmés (OEM Mercedes ou moteur OM651) : ${confirmed}`);
  console.log(`  🟡  Cross-ref générique (Denso/Sanden…)     : ${generic}`);
  console.log(`  ⚠️   Ambigus (cross-ref + refs marque tierce): ${ambiguous}`);
  console.log(`  ❌  Aucun match TecDoc                       : ${noMatch}`);
  console.log(`  ─   Total produits                           : ${products.length}`);
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
