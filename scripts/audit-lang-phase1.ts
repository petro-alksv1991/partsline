/**
 * PHASE 0 — Comparaison FR vs EN des noms TecDoc pour 10 nodeIds connus
 * PHASE 1 — Audit exhaustif slug × {union de facets 6 kTypes} → score + groupe A/B/C
 *
 * Usage: npx tsx scripts/audit-lang-phase1.ts
 *
 * Véhicules utilisés pour agréger la taxonomie TecDoc (union des facets) :
 *   108006 Mercedes C-Class T-Model S205
 *   119579 Mercedes Sprinter B906 219 CDI
 *    32161 Mercedes E-Class W212
 *    30942 Mercedes Sprinter B906 210 CDI
 *   128181 VW Arteon 3H7/3H8 2.0 TSI
 *   136030 Mercedes Vito W447 V220d
 */
import * as dotenv from 'dotenv';
// Override DATABASE_URL vers prod avant tout import Prisma
process.env.DATABASE_URL =
  'postgresql://doadmin:AVNS_zXQc2HGEszM-zbLRMIi@partsline-db-do-user-33885932-0.j.db.ondigitalocean.com:25060/defaultdb?sslmode=require';
dotenv.config();

import { getAssemblyGroupFacets } from '../lib/tecdoc';
import { resolveNodeIds, SLUG_SYNONYMS, normalizeWords, wordMatchScore } from '../lib/category-match';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

// ── Connexion DB production DigitalOcean via Prisma (même méthode que list-cats.ts) ─
const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});
const prisma = new PrismaClient({ adapter });

// ── Véhicules de référence ────────────────────────────────────────────────────
const KTYPES = [
  { kt: 108006, label: 'Mercedes C-Class T-Model S205' },
  { kt: 119579, label: 'Mercedes Sprinter B906 219 CDI' },
  { kt:  32161, label: 'Mercedes E-Class W212' },
  { kt:  30942, label: 'Mercedes Sprinter B906 210 CDI' },
  { kt: 128181, label: 'VW Arteon 3H7/3H8 2.0 TSI' },
  { kt: 136030, label: 'Mercedes Vito W447 V220d' },
];

// ── nodeIds avec noms connus — vérification FR vs EN ─────────────────────────
const KNOWN_NODES: Array<{ id: number; expected: string }> = [
  { id: 100261, expected: 'Filtre à carburant' },
  { id: 100051, expected: 'Kit d\'embrayage' },
  { id: 100346, expected: 'Filtre d\'habitacle' },
  { id: 100112, expected: 'Vase d\'expansion' },
  { id: 100791, expected: 'Recyclage des gaz d\'échappement' },
  { id: 100240, expected: 'Boîte de vitesse automatique' },
  { id: 100371, expected: 'Coupelle de suspension' },
  { id: 100208, expected: 'Bras oscillant' },
  { id: 100062, expected: 'Arbre de transmission' },
  { id: 100393, expected: 'Refroidisseur d\'air de suralimentation' },
];

// ── Catégories déjà vérifiées manuellement dans les sessions précédentes ───────
// Source: SLUG_NODEID_OVERRIDE + SLUG_SYNONYMS (tous confirmés ou corrigés)
const MANUALLY_VERIFIED = new Set([
  'composants-lectriques-de-la-climatisation',
  'rservoir-de-liquide-de-direction-assiste',
  'capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement',
  'rservoirs-de-carburant-et-composants-associs',
  'dmarreur',
  'joint-d-tanchit-vilebrequin',
  'joint-d-tanchit-arbre-cames',
  'composants-de-recirculation-des-gaz-d-chappement',
  'vase-d-expansion-liquide-de-refroidissement',
  'kit-d-embrayage-et-volant-moteur',
  'kit-de-vidange-d-huile-pour-transmission-automatique',
  'filtre-dhabitacle',
  'composants-dembrayage',
  'rcepteur-dembrayage',
  'composants-de-ladmission',
  'kit-de-protection-damortisseur-et-bute-lastique-de-suspension',
  'cardan',
  'intercooler',
  'culbuteur',
  'joints-rotule-et-composants-associs',
  'filtre-de-transmission-automatique',
  'bras-de-suspension-et-composants-associs',
  'joint-de-cache-culbuteurs',
  'pompe-lave-phare',
]);

// ── Résolution nodeId → nom depuis l'union des facets ────────────────────────
type FacetMap = Map<number, { name_fr: string; name_en: string; count: number }>;

async function buildFacetMap(): Promise<FacetMap> {
  const map: FacetMap = new Map();
  for (const { kt, label } of KTYPES) {
    process.stdout.write(`  Facets kType=${kt} (${label})...`);
    const [fr_facets, en_facets] = await Promise.all([
      getAssemblyGroupFacets(kt, 'P', 'FR', 'fr').catch(() => []),
      getAssemblyGroupFacets(kt, 'P', 'FR', 'en').catch(() => []),
    ]);
    // merge FR
    for (const f of fr_facets) {
      const existing = map.get(f.assemblyGroupNodeId);
      if (!existing) {
        map.set(f.assemblyGroupNodeId, { name_fr: f.assemblyGroupName, name_en: '', count: f.count });
      }
    }
    // merge EN names
    for (const f of en_facets) {
      const existing = map.get(f.assemblyGroupNodeId);
      if (existing && !existing.name_en) existing.name_en = f.assemblyGroupName;
      else if (!existing) map.set(f.assemblyGroupNodeId, { name_fr: '', name_en: f.assemblyGroupName, count: f.count });
    }
    process.stdout.write(` FR=${fr_facets.length} EN=${en_facets.length}\n`);
  }
  return map;
}

// ── Score slug contre les facets ─────────────────────────────────────────────
function bestScore(slug: string, facets: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }>) {
  const subWords = normalizeWords(slug.replace(/-/g, ' '));
  let best = 0, bestName = '', bestNodeId = 0;
  for (const f of facets) {
    const sc = wordMatchScore(subWords, normalizeWords(f.assemblyGroupName));
    if (sc > best) { best = sc; bestName = f.assemblyGroupName; bestNodeId = f.assemblyGroupNodeId; }
  }
  return { score: +best.toFixed(3), name: bestName, nodeId: bestNodeId };
}

// ── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  // ── PHASE 0 : Comparaison FR vs EN ────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log('PHASE 0 — COMPARAISON FR vs EN pour 10 nodeIds connus');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  // Utilise kType=119579 (Sprinter 219 CDI, riche en facets) pour la comparaison
  const [fr_ref, en_ref] = await Promise.all([
    getAssemblyGroupFacets(119579, 'P', 'FR', 'fr'),
    getAssemblyGroupFacets(119579, 'P', 'FR', 'en'),
  ]);
  const fr_map = new Map(fr_ref.map(f => [f.assemblyGroupNodeId, f.assemblyGroupName]));
  const en_map = new Map(en_ref.map(f => [f.assemblyGroupNodeId, f.assemblyGroupName]));

  const col1 = 'nodeId'.padEnd(8);
  const col2 = 'Attendu (projet)'.padEnd(42);
  const col3 = 'FR TecDoc'.padEnd(50);
  const col4 = 'EN TecDoc';
  console.log(`${col1} ${col2} ${col3} ${col4}`);
  console.log('─'.repeat(170));

  let fr_exact = 0, en_exact = 0, fr_present = 0, en_present = 0;
  for (const { id, expected } of KNOWN_NODES) {
    const fr_name = fr_map.get(id) ?? '(absent)';
    const en_name = en_map.get(id) ?? '(absent)';
    if (fr_name !== '(absent)') fr_present++;
    if (en_name !== '(absent)') en_present++;
    // Vérification roughe : mots attendus dans le nom TecDoc
    const exp_words = normalizeWords(expected);
    const fr_score  = wordMatchScore(exp_words, normalizeWords(fr_name));
    const en_score  = wordMatchScore(exp_words, normalizeWords(en_name));
    if (fr_score >= 0.6) fr_exact++;
    if (en_score >= 0.6) en_exact++;
    console.log(
      `${String(id).padEnd(8)} ${expected.slice(0,41).padEnd(42)} ${fr_name.slice(0,49).padEnd(50)} ${en_name}`,
    );
  }

  console.log('\n── Résumé FR vs EN ──────────────────────────────────────────────────');
  console.log(`Présents dans facets kType=119579 : FR=${fr_present}/10  EN=${en_present}/10`);
  console.log(`Score ≥ 0.6 vs attendu            : FR=${fr_exact}/10   EN=${en_exact}/10`);
  console.log('\n── Langue recommandée ───────────────────────────────────────────────');

  // Heuristique de recommandation basée sur les résultats
  const fr_wins = fr_exact >= en_exact && fr_present >= en_present;
  const recommendation = fr_wins
    ? 'FRANÇAIS — les noms FR ont un meilleur alignement avec les slugs du site (générés en FR). Utiliser lang=fr pour toutes les vérifications.'
    : 'ANGLAIS — les noms EN sont plus stables/standardisés. Utiliser lang=en pour les vérifications, avec colonne FR pour la lisibilité.';
  console.log(`→ ${recommendation}`);

  // ── PHASE 1 : Union des facets ────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('PHASE 1 — AUDIT EXHAUSTIF : Union taxonomie TecDoc × catégories DB');
  console.log('══════════════════════════════════════════════════════════════════════\n');

  // 1. Construire la FacetMap union (FR + EN) pour tous les kTypes
  console.log('[1/3] Agrégation des facets TecDoc (6 kTypes × FR+EN)...');
  const facetMap = await buildFacetMap();
  console.log(`  → Union : ${facetMap.size} assemblyGroupNodeIds distincts\n`);

  // Construire un tableau plat des facets union (FR) pour le scoring
  const allFacets_fr = [...facetMap.entries()].map(([nodeId, { name_fr }]) => ({
    assemblyGroupNodeId: nodeId,
    assemblyGroupName: name_fr || '',
    count: 0,
  })).filter(f => f.assemblyGroupName);

  // 2. Récupérer toutes les catégories feuilles actives depuis la DB prod
  console.log('[2/3] Récupération des catégories depuis la DB production...');
  let dbCats: Array<{ slug: string; name: string; parentSlug: string; productCount: number }>;
  try {
    const cats = await prisma.category.findMany({
      where:   { parentId: { not: null } },
      select:  { slug: true, name: true, parent: { select: { slug: true } } },
      orderBy: { slug: 'asc' },
    });
    const counts = await prisma.product.groupBy({
      by:    ['categoryId'],
      where: { isActive: true, quantityStock: { gt: 0 } },
      _count: { id: true },
    });
    const countMap = new Map(counts.map((c: { categoryId: number; _count: { id: number } }) => [c.categoryId, c._count.id]));
    // We need id for the countMap lookup — fetch again with id
    const catsWithId = await prisma.category.findMany({
      where:   { parentId: { not: null } },
      select:  { id: true, slug: true, name: true, parent: { select: { slug: true } } },
      orderBy: { slug: 'asc' },
    });
    dbCats = catsWithId.map((c: { id: number; slug: string; name: string; parent: { slug: string } | null }) => ({
      slug:         c.slug,
      name:         c.name,
      parentSlug:   c.parent?.slug ?? '',
      productCount: countMap.get(c.id) ?? 0,
    }));
    await prisma.$disconnect();
    console.log(`  → ${dbCats.length} catégories feuilles trouvées en DB prod\n`);
  } catch (e) {
    console.error('  ✗ Erreur DB production :');
    console.error(e);
    await prisma.$disconnect().catch(() => {});
    process.exit(1);
  }

  // 3. Pour chaque catégorie, calculer le meilleur score + nodeId candidat
  console.log('[3/3] Calcul des scores resolveNodeIds (kType=119579, représentatif)...\n');

  type AuditRow = {
    slug: string;
    name: string;
    parent: string;
    products: number;
    group: 'A' | 'B' | 'C';
    nodeIds: number[];
    via: string;
    score: number;
    bestMatch: string;
    note: string;
  };

  const rows: AuditRow[] = [];

  for (const cat of dbCats) {
    let nodeIds: number[] = [];
    let via = '';
    let score = 0;
    let bestMatch = '';
    let note = '';

    try {
      const res = await resolveNodeIds(119579, cat.slug);
      nodeIds    = res.nodeIds;
      via        = res.via;
      score      = res.bestScore;
      bestMatch  = res.bestMatch;
    } catch {
      via   = 'ERROR';
      note  = 'resolveNodeIds threw';
    }

    // Groupe
    let group: 'A' | 'B' | 'C';
    if (MANUALLY_VERIFIED.has(cat.slug)) {
      group = 'A';
    } else if (
      via === 'override' ||
      (nodeIds.length > 0 && score >= 0.6) ||
      (nodeIds.length > 0 && via.startsWith('synonym'))
    ) {
      group = 'B';
    } else {
      group = 'C';
    }

    // Pour les cas FAILED/keyword/low-score, montrer le meilleur candidat de l'union
    if (nodeIds.length === 0 || score < 0.4) {
      const union = bestScore(cat.slug, allFacets_fr);
      if (union.nodeId && !note) {
        note = `meilleur union: "${union.name}" (${union.nodeId}) score=${union.score}`;
      }
    }

    // Enrichir bestMatch avec le nom EN depuis facetMap si dispo
    const enNames = nodeIds
      .map(id => facetMap.get(id)?.name_en ?? '')
      .filter(Boolean);

    rows.push({
      slug: cat.slug,
      name: cat.name,
      parent: cat.parentSlug,
      products: cat.productCount,
      group,
      nodeIds,
      via,
      score,
      bestMatch: bestMatch || '—',
      note: enNames.length > 0 ? `EN: ${enNames.join(', ')}` + (note ? ' | ' + note : '') : note,
    });
  }

  // ── Affichage ───────────────────────────────────────────────────────────────
  const groupA = rows.filter(r => r.group === 'A').sort((a, b) => a.slug.localeCompare(b.slug));
  const groupB = rows.filter(r => r.group === 'B').sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
  const groupC = rows.filter(r => r.group === 'C').sort((a, b) => b.products - a.products || a.slug.localeCompare(b.slug));

  function printRow(r: AuditRow) {
    const nodeStr = r.nodeIds.length > 0 ? `[${r.nodeIds.join(',')}]` : '[]';
    const scoreStr = r.score > 0 ? r.score.toFixed(3) : '—';
    console.log(
      `  ${r.slug.slice(0,50).padEnd(51)} ${String(r.products).padStart(5)} prods` +
      `  ${r.via.padEnd(25)} ${scoreStr.padStart(6)}  ${nodeStr.padEnd(20)}` +
      `  "${r.bestMatch.slice(0, 45)}"` +
      (r.note ? `\n    ↳ ${r.note}` : ''),
    );
  }

  // ── GROUPE A ─────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log(`GROUPE A — VÉRIFIÉ MANUELLEMENT (${groupA.length} catégories)`);
  console.log('Reporter directement dans la table finale — aucune vérification requise');
  console.log('══════════════════════════════════════════════════════════════════════');
  for (const r of groupA) printRow(r);

  // ── GROUPE B ─────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log(`GROUPE B — SCORE ÉLEVÉ / NON AMBIGU (${groupB.length} catégories)`);
  console.log('Probablement corrects — vérification rapide (≤ 1min par ligne)');
  console.log('══════════════════════════════════════════════════════════════════════');
  for (const r of groupB) printRow(r);

  // ── GROUPE C ─────────────────────────────────────────────────────────────
  console.log('\n══════════════════════════════════════════════════════════════════════');
  console.log(`GROUPE C — SCORE FAIBLE / AMBIGU (${groupC.length} catégories)`);
  console.log('Vérification manuelle approfondie requise (chercher dans TecDoc manuel)');
  console.log('══════════════════════════════════════════════════════════════════════');
  for (const r of groupC) printRow(r);

  // ── Récapitulatif ────────────────────────────────────────────────────────
  console.log('\n\n══════════════════════════════════════════════════════════════════════');
  console.log('RÉCAPITULATIF');
  console.log('══════════════════════════════════════════════════════════════════════');
  console.log(`Catégories totales analysées : ${rows.length}`);
  console.log(`  Groupe A (vérifiés)    : ${groupA.length}`);
  console.log(`  Groupe B (fiables)     : ${groupB.length}`);
  console.log(`  Groupe C (à vérifier)  : ${groupC.length}`);
  console.log(`\nFacets TecDoc union (${KTYPES.length} kTypes) : ${facetMap.size} nodeIds distincts`);

  // Slugs du groupe C sans aucun nodeId résolu
  const c_empty = groupC.filter(r => r.nodeIds.length === 0);
  if (c_empty.length > 0) {
    console.log(`\nGroupe C sans nodeId résolu (${c_empty.length}) — priorité maximale de vérification :`);
    for (const r of c_empty) {
      console.log(`  ✗ ${r.slug}  (${r.products} produits)  ${r.note}`);
    }
  }
}

main().catch(e => { console.error(e); process.exit(1); });
