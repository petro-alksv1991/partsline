/**
 * Tests d'impact pré-commit pour les corrections Groupe C :
 *   - 3 key mismatches SLUG_SYNONYMS
 *   - 9 SLUG_NODEID_OVERRIDE
 *   - 3 cas incertains (capteur-abs, pompe-lave-glace, silent-bloc)
 *
 * Pour chaque catégorie avec stock > 0 : compare visible avant/après sur 4 kTypes.
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/verify-groupc-impact.ts
 */
import * as dotenv from 'dotenv';
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

import { getArticlesByVehicle, getAssemblyGroupFacets } from '../lib/tecdoc';
import { buildOemSet, getRefs, matchAndScoreOemSet } from '../lib/oem-match';
import { normalizeWords, wordMatchScore } from '../lib/category-match';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const prisma = new PrismaClient({ adapter });

const KTYPES = [
  { kt: 108006, label: 'C-Class S205' },
  { kt: 119579, label: 'Sprinter 219 CDI' },
  { kt:  32161, label: 'E-Class W212' },
  { kt:  30942, label: 'Sprinter 210 CDI' },
];

type Product = { sku: string; title: string; code: string; crossCode: string };

async function countVisible(prods: Product[], nodeIds: number[], kt: number) {
  const articles = await getArticlesByVehicle({
    kTypeNumber: kt,
    assemblyGroupNodeIds: nodeIds.length > 0 ? nodeIds : undefined,
    articleCountry: 'FR', lang: 'fr',
  });
  const oemSet = buildOemSet(articles.articles);
  const visible = prods.filter(p => matchAndScoreOemSet(getRefs(p as any) as any, oemSet) >= 1).map(p => p.sku);
  return { visible, total: prods.length };
}

async function impactTest(
  label: string,
  slug: string,
  beforeNodeIds: number[],
  afterNodeIds: number[],
): Promise<void> {
  const prods = await prisma.product.findMany({
    where: { isActive: true, quantityStock: { gt: 0 }, category: { slug } },
    select: { sku: true, title: true, code: true, crossCode: true },
  });

  if (prods.length === 0) {
    console.log(`\n  ${label} — aucun produit en stock`);
    return;
  }

  console.log(`\n── ${label} (${prods.length} prods) ──`);
  console.log(`   avant  : [${beforeNodeIds.join(',')}]`);
  console.log(`   après  : [${afterNodeIds.join(',')}]`);

  let anyChange = false;
  for (const { kt, label: klabel } of KTYPES) {
    const bef = await countVisible(prods as Product[], beforeNodeIds, kt);
    const aft = await countVisible(prods as Product[], afterNodeIds, kt);
    const gained = aft.visible.filter(s => !bef.visible.includes(s));
    const lost   = bef.visible.filter(s => !aft.visible.includes(s));
    const tag = gained.length > 0 ? '✓ GAIN' : lost.length > 0 ? '✗ PERTE' : '= STABLE';
    if (gained.length > 0 || lost.length > 0) anyChange = true;
    console.log(`   kType=${kt} (${klabel}): ${tag}  avant=${bef.visible.length} après=${aft.visible.length}/${prods.length}${gained.length > 0 ? `  +[${gained.join(',')}]` : ''}${lost.length > 0 ? `  -[${lost.join(',')}]` : ''}`);
  }
  if (!anyChange) console.log('   → Pas de changement de visibilité sur ces 4 kTypes');
}

// Cherche le meilleur nodeId pour un synonym via le kType le plus riche
async function verifySynonymMatch(synonym: string, kt = 119579): Promise<{ score: number; nodeId: number; name: string }> {
  const facets = await getAssemblyGroupFacets(kt, 'P', 'FR', 'fr').catch(() => []);
  const synW = normalizeWords(synonym);
  let best = { score: 0, nodeId: 0, name: '' };
  for (const f of facets) {
    const sc = wordMatchScore(synW, normalizeWords(f.assemblyGroupName));
    if (sc > best.score) best = { score: sc, nodeId: f.assemblyGroupNodeId, name: f.assemblyGroupName };
  }
  return best;
}

async function main() {
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('TESTS D\'IMPACT — Corrections Groupe C');
  console.log('══════════════════════════════════════════════════════════════════════');

  // ── 1. KEY MISMATCHES SLUG_SYNONYMS ─────────────────────────────────────
  console.log('\n\n=== SECTION 1 — KEY MISMATCHES SLUG_SYNONYMS ===');
  console.log('(après correction, la couche synonyme s\'active avec score >= 0.6)');

  // rcepteur-d-embrayage
  {
    const m = await verifySynonymMatch('commande embrayage');
    console.log(`\n  rcepteur-d-embrayage : synonym "commande embrayage" → score=${m.score.toFixed(3)} → ${m.nodeId} "${m.name}"`);
    await impactTest('rcepteur-d-embrayage (fix key mismatch → 100079)', 'rcepteur-d-embrayage', [100054,100079,100050,100051], [100079]);
  }

  // composants-de-l-admission
  {
    const m = await verifySynonymMatch('collecteur admission');
    console.log(`\n  composants-de-l-admission : synonym "collecteur admission" → score=${m.score.toFixed(3)} → ${m.nodeId} "${m.name}"`);
    await impactTest('composants-de-l-admission (fix key mismatch → 100494)', 'composants-de-l-admission', [100386], [m.nodeId]);
  }

  // kit-de-protection-d-amortisseur
  {
    const m = await verifySynonymMatch('coupelle suspension amortisseur');
    console.log(`\n  kit-de-protection-d-amortisseur... : synonym "coupelle suspension amortisseur" → score=${m.score.toFixed(3)} → ${m.nodeId} "${m.name}"`);
    await impactTest('kit-de-protection-d-amortisseur... (fix key mismatch → 100371)', 'kit-de-protection-d-amortisseur-et-bute-lastique-de-suspension', [100371,100381], [100371]);
  }

  // ── 2. SLUG_NODEID_OVERRIDE ──────────────────────────────────────────────
  console.log('\n\n=== SECTION 2 — SLUG_NODEID_OVERRIDE ===');

  await impactTest('barre-stabilisatrice (100601,100603 → 100573,100210)', 'barre-stabilisatrice-et-composants-associs', [100601,100603], [100573,100210]);
  await impactTest('compresseur-de-climatisation (remove 100243 → 100354,100391)', 'compresseur-de-climatisation', [100243,100391,100354], [100354,100391]);
  await impactTest('coupelle-d-amortisseur (→ 100371 seul)', 'coupelle-d-amortisseur', [100121,100371,100381], [100371]);
  await impactTest('composants-et-courroie-accessoire (add 100431,100432)', 'composants-et-courroie-accessoire', [100718,100634,100630], [100431,100432,100630]);
  await impactTest('pompe-eau-et-composants (→ 100091,100088)', 'pompe-eau-et-composants', [], [100091,100088]);  // [] = TRONCATURE actuel
  await impactTest('joint-spi-diffrentiel (100379 → 100580)', 'joint-spi-diffrentiel', [100379], [100580]);
  await impactTest('condenseur-de-climatisation (→ 100355 seul)', 'condenseur-de-climatisation', [100243,100355], [100355]);
  await impactTest('cble-de-frein-main (16 nodeIds → 100034)', 'cble-de-frein-main', [100006,100032,100027,100807,100035,100626,100627,102964,100034,100031,102248,102244,102208,100026,100030,100025], [100034]);
  await impactTest('refroidisseur-d-huile (100393 → [] TRONCATURE)', 'refroidisseur-d-huile', [100393], []);

  // ── 3. CAS INCERTAINS ────────────────────────────────────────────────────
  console.log('\n\n=== SECTION 3 — CAS INCERTAINS (identifier le bon nodeId) ===');

  // capteur-abs : chercher "Capteur de vitesse de roue" spécifique
  const facets = await getAssemblyGroupFacets(119579, 'P', 'FR', 'fr').catch(() => []);
  const facetById = new Map(facets.map(f => [f.assemblyGroupNodeId, f.assemblyGroupName]) as any);

  const absNodeIds = [103062,103414,103047,102809,100268,100048,100794,102747,100553,100478,100334,100704];
  console.log('\n── capteur-abs — noms des 12 nodeIds actuels :');
  for (const id of absNodeIds) {
    const name = facetById.get(id) ?? '(absent kType=119579)';
    console.log(`   ${id} = "${name}"`);
  }
  // Chercher "ABS" ou "roue vitesse" dans les facets
  const absCandidates = facets.filter(f => {
    const n = f.assemblyGroupName.toLowerCase();
    return n.includes('abs') || n.includes('vitesse de roue') || n.includes('wheel speed');
  });
  console.log(`   Candidats "ABS/vitesse de roue" dans les 560 facets du kType=119579 :`);
  absCandidates.length > 0
    ? absCandidates.forEach(f => console.log(`   → ${f.assemblyGroupNodeId} "${f.assemblyGroupName}"`))
    : console.log('   → Aucun candidat spécifique trouvé');

  // pompe-de-lave-glace : tester 100135 vs [100133,136,134,135,137]
  console.log('\n── pompe-de-lave-glace — 100135="Pompe-à-eau / essuie-glaces" :');
  await impactTest('pompe-de-lave-glace (→ 100135 seul)', 'pompe-de-lave-glace', [100133,100136,100134,100135,100137], [100135]);

  // silent-bloc-d-essieu : tester 706086 "Support/coussinet/palier"
  console.log('\n── silent-bloc-d-essieu — candidat 706086 :');
  console.log(`   706086 = "${facetById.get(706086) ?? '(absent kType=119579)'}" — chercher sur E-Class/Sprinter`);
  // Tester sur kType 32161 (E-Class W212) qui a peut-être plus de pièces essieu
  const facets2 = await getAssemblyGroupFacets(32161, 'P', 'FR', 'fr').catch(() => []);
  const fById2 = new Map(facets2.map(f => [f.assemblyGroupNodeId, f.assemblyGroupName]) as any);
  console.log(`   706086 sur kType=32161 (E-Class) = "${fById2.get(706086) ?? '(absent)'}"`);
  const silentCandidates = facets2.filter(f => {
    const n = f.assemblyGroupName.toLowerCase();
    return n.includes('palier') || n.includes('coussinet') || n.includes('silent') || n.includes('support');
  });
  console.log(`   Candidats "silent/palier/coussinet" sur E-Class :`);
  silentCandidates.slice(0, 8).forEach(f => console.log(`   → ${f.assemblyGroupNodeId} "${f.assemblyGroupName}"`));
  await impactTest('silent-bloc-d-essieu (→ 706086)', 'silent-bloc-d-essieu', [100400,100587,100207,706380,100212,100013], [706086]);

  await prisma.$disconnect();
  console.log('\n\n══ FIN TESTS D\'IMPACT ══');
}

main().catch(e => { console.error(e); process.exit(1); });
