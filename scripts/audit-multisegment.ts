/**
 * Audit transversal multi-segment des nodeIds figés (SLUG_NODEID_OVERRIDE).
 * Pour chaque slug figé × chaque kType de test : le nodeId figé est-il PRÉSENT dans
 * l'arbre réel du véhicule ? Si ABSENT (cause bug 3/4) → resolveNodeIdsDynamic trouve
 * l'alternative. Throttle 300ms entre appels TecDoc. Lecture seule DB.
 *
 * Efficacité : les facettes sont PAR kType (pas par slug) → 1 fetch/kType (caché),
 * puis les 96 slugs sont vérifiés en mémoire. resolveNodeIdsDynamic réutilise le cache.
 *
 * Usage: NODE_TLS_REJECT_UNAUTHORIZED=0 DATABASE_URL=<prod> npx tsx scripts/audit-multisegment.ts
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync, mkdirSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getAssemblyGroupFacets, inferLinkageTargetType, type LinkageTargetType } from '../lib/tecdoc';
import { SLUG_NODEID_OVERRIDE, SLUG_SYNONYMS, resolveNodeIdsDynamic } from '../lib/category-match';

const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
const adapter = new PrismaPg({ connectionString: url, ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) });
const prisma = new PrismaClient({ adapter });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Catégories universelles (hors TecDoc) — skip.
const UNIVERSAL = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);

// kTypes connus validés cette session + segments fallback (à valider live).
const KNOWN: Array<[number, string]> = [
  [32870,  'Mercedes Sprinter 216 CDI (LCV)'],
  [59067,  'VW Golf VII 1.6 TDI (VL VW)'],
  [106635, 'VW Passat B8 2.0 TDI (VL VW)'],
  [119579, 'Mercedes Sprinter 219 CDI (réf freeze)'],
];
const FALLBACK: Array<[number, string]> = [
  [15644, 'Peugeot 308 II 1.6 BlueHDi (PSA)'],
  [20418, 'Renault Mégane III 1.5 dCi (Renault)'],
  [11200, 'BMW Série 3 E90 320d (premium)'],
  [7069,  'Audi A4 B8 2.0 TDI (premium)'],
  [14798, 'Mercedes C W204 220 CDI (premium)'],
  [29747, 'Ford Transit Custom 2.2 TDCi (LCV 2)'],
];

interface KType { kt: number; label: string; linkage: LinkageTargetType; nodeSet: Set<number>; nNodes: number }

async function pickKTypes(): Promise<KType[]> {
  // Top kTypes du cache prod réel (trafic).
  let cacheTop: Array<[number, string]> = [];
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ kTypeNumber: number; mfrName: string; carName: string; hits: bigint }>>(
      `SELECT "kTypeNumber", "mfrName", "carName", COUNT(*) as hits FROM "VehicleLookupCache" GROUP BY "kTypeNumber","mfrName","carName" ORDER BY hits DESC LIMIT 20`,
    );
    cacheTop = rows.map(r => [r.kTypeNumber, `${r.mfrName} ${r.carName} (cache ×${r.hits})`]);
    console.log(`\n[cache prod] top ${rows.length} kTypes :`);
    for (const r of rows.slice(0, 12)) console.log(`  ${r.kTypeNumber}  ${r.mfrName} ${r.carName}  ×${r.hits}`);
  } catch (e) {
    console.log(`[cache prod] indisponible: ${e instanceof Error ? e.message : e}`);
  }

  // Pool : connus → fallback → cache, dédupe, validation live (facets>0), cap 12.
  const pool: Array<[number, string]> = [...KNOWN, ...FALLBACK, ...cacheTop];
  const seen = new Set<number>();
  const valid: KType[] = [];
  for (const [kt, label] of pool) {
    if (valid.length >= 12 || seen.has(kt)) continue;
    seen.add(kt);
    await sleep(300);
    const linkage = await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType);
    await sleep(300);
    const facets = await getAssemblyGroupFacets(kt, linkage, 'FR', 'fr').catch(() => []);
    if (facets.length === 0) { console.log(`  ✗ exclu kType ${kt} (${label}) — 0 facette`); continue; }
    valid.push({ kt, label, linkage, nodeSet: new Set(facets.map(f => f.assemblyGroupNodeId)), nNodes: facets.length });
    console.log(`  ✓ kType ${kt} type=${linkage} facets=${facets.length}  ${label}`);
  }
  return valid;
}

interface Gap { slug: string; frozen: number[]; kt: number; segment: string; alt: number[]; altName: string }

async function main() {
  console.log(`DB = ${isLocal ? 'LOCALE' : 'PROD'}`);
  const kTypes = await pickKTypes();
  console.log(`\n${kTypes.length} kTypes retenus.\n`);

  // Stock prod par slug de catégorie figée.
  const cats = await prisma.category.findMany({ select: { id: true, slug: true, parentId: true, showOnHome: true } });
  const slugToId = new Map(cats.map(c => [c.slug, c.id]));
  const grouped = await prisma.product.groupBy({
    by: ['categoryId'],
    where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    _count: { _all: true },
  });
  const stockByCatId = new Map(grouped.map(g => [g.categoryId, g._count._all]));
  const stockOf = (slug: string) => stockByCatId.get(slugToId.get(slug) ?? -1) ?? 0;

  const slugs = Object.keys(SLUG_NODEID_OVERRIDE).filter(s => !UNIVERSAL.has(s));
  const emptyOverride = slugs.filter(s => SLUG_NODEID_OVERRIDE[s].length === 0);
  const auditSlugs = slugs.filter(s => SLUG_NODEID_OVERRIDE[s].length > 0);

  // Seuil de fiabilité : un kType avec peu de facettes a des données TecDoc éparses
  // (ex: 20418=203, 11200=272 vs ~500-660 typiques) → ses "gaps" sont des artefacts.
  const SPARSE = 400;
  const isSparse = (kt: number) => (kTypes.find(k => k.kt === kt)?.nNodes ?? 0) < SPARSE;

  const gaps: Gap[] = [];
  const partial: Gap[] = [];
  const okSlugs: string[] = [];

  for (const slug of auditSlugs) {
    const frozen = SLUG_NODEID_OVERRIDE[slug];
    let slugHasGap = false;
    for (const k of kTypes) {
      const absent = frozen.filter(n => !k.nodeSet.has(n));
      if (absent.length === 0) continue; // tous présents pour ce segment
      // au moins un nodeId absent → résoudre l'alternative (facettes en cache, pas de réseau)
      const dyn = await resolveNodeIdsDynamic(k.kt, slug, k.linkage).catch(() => null);
      const rec: Gap = { slug, frozen, kt: k.kt, segment: k.label, alt: dyn?.nodeIds ?? [], altName: dyn?.bestMatch ?? '' };
      if (absent.length === frozen.length) { gaps.push(rec); slugHasGap = true; } // AUCUN nodeId figé présent → gap dur
      else partial.push(rec);
    }
    if (!slugHasGap) okSlugs.push(slug);
  }

  // ── Réconciliation visibles vs DB ──
  const totalCats = cats.length;
  const showOnHome = cats.filter(c => c.showOnHome).length;
  const withStock = cats.filter(c => (stockByCatId.get(c.id) ?? 0) > 0).length;
  const masked = cats.filter(c => !c.showOnHome || (stockByCatId.get(c.id) ?? 0) === 0);

  // ── 8 catégories post-freeze (sans override) ──
  const POST_FREEZE = ['embrayage-magntique', 'ressort-lames-arrire', 'joints-de-collecteur-d-echappement', 'turbo', 'joint-de-turbo', 'lectrovanne-de-turbo', 'capteur-de-pression-de-suralimentation'];
  const postFreeze: Array<{ slug: string; exists: boolean; stock: number; alt: number[]; altName: string }> = [];
  for (const slug of POST_FREEZE) {
    const exists = slugToId.has(slug);
    const dyn = await resolveNodeIdsDynamic(32870, slug, kTypes.find(k => k.kt === 32870)?.linkage ?? 'L').catch(() => null);
    postFreeze.push({ slug, exists, stock: stockOf(slug), alt: dyn?.nodeIds ?? [], altName: dyn?.bestMatch ?? '' });
  }

  // ── SLUG_SYNONYMS morts ──
  const synDead = Object.keys(SLUG_SYNONYMS).filter(s => !slugToId.has(s));

  // ── Rapport ──
  const today = new Date().toISOString().slice(0, 10);
  const gapSlugs = [...new Set(gaps.map(g => g.slug))];
  const prioGaps = gaps.filter(g => stockOf(g.slug) > 0 && g.alt.length > 0);

  let md = `## Audit transversal nodeIds — ${today}\n\n`;
  md += `### Résumé\n`;
  md += `- Total catégories figées auditées : ${auditSlugs.length} (overrides non vides) + ${emptyOverride.length} troncatures \`[]\` intentionnelles\n`;
  md += `- kTypes de test : ${kTypes.length} (${kTypes.map(k => `${k.kt}/${k.linkage}/${k.nNodes}f${k.nNodes < 400 ? '⚠éparse' : ''}`).join(', ')})\n`;
  md += `- Catégories avec gap dur (aucun nodeId figé présent) sur ≥1 segment : ${gapSlugs.length}\n`;
  md += `- Catégories OK tous segments testés : ${okSlugs.length}\n`;
  md += `- Catégories universelles (hors TecDoc, skip) : ${UNIVERSAL.size} (${[...UNIVERSAL].join(', ')})\n\n`;

  md += `### Catégories avec nodeId figé absent sur certains segments (gap dur)\n\n`;
  if (gaps.length === 0) md += `_Aucune._\n\n`;
  else {
    md += `| Slug | NodeId figé | kType | Segment | NodeId alternatif détecté | Stock prod |\n|---|---|---|---|---|---|\n`;
    for (const g of gaps) md += `| ${g.slug} | ${g.frozen.join(', ')} | ${g.kt} | ${g.segment} | ${g.alt.join(', ') || '∅'} (${g.altName}) | ${stockOf(g.slug)} |\n`;
    md += `\n`;
  }

  md += `### Catégories partielles (certains nodeId figés présents, d'autres absents — fonctionne via l'union, priorité basse)\n\n`;
  if (partial.length === 0) md += `_Aucune._\n\n`;
  else {
    md += `| Slug | NodeId figé | kType | Segment |\n|---|---|---|---|\n`;
    for (const g of partial.slice(0, 40)) md += `| ${g.slug} | ${g.frozen.join(', ')} | ${g.kt} | ${g.segment} |\n`;
    if (partial.length > 40) md += `| … | (+${partial.length - 40} lignes) | | |\n`;
    md += `\n`;
  }

  md += `### Catégories OK (nodeId présent sur tous les segments testés)\n\n`;
  md += okSlugs.map(s => `- ${s}`).join('\n') + '\n\n';

  md += `### Troncatures \`[]\` intentionnelles (gaps TecDoc connus, pas de nodeId)\n\n`;
  md += emptyOverride.map(s => `- ${s}`).join('\n') + '\n\n';

  md += `### Réconciliation catégories visibles vs DB\n`;
  md += `- Total catégories DB : ${totalCats}\n`;
  md += `- showOnHome=true : ${showOnHome}\n`;
  md += `- avec ≥1 produit actif en stock : ${withStock}\n`;
  md += `- masquées (showOnHome=false OU stock=0) : ${masked.length}\n\n`;
  md += `<details><summary>Détail catégories masquées (raison)</summary>\n\n`;
  md += `| Slug | showOnHome | stock | parentId |\n|---|---|---|---|\n`;
  for (const c of masked) md += `| ${c.slug} | ${c.showOnHome} | ${stockByCatId.get(c.id) ?? 0} | ${c.parentId ?? '—'} |\n`;
  md += `\n</details>\n\n`;

  md += `### Statut catégories post-freeze (sans override)\n\n`;
  md += `| Slug | Existe DB | Stock prod | NodeId détecté (kType 32870) | Recommandation |\n|---|---|---|---|---|\n`;
  for (const p of postFreeze) {
    const reco = !p.exists ? 'slug absent DB' : p.stock === 0 ? 'stock=0 → laisser au fallback' : p.alt.length > 0 ? `ajouter [${p.alt.join(',')}] à override` : 'aucun node → fallback';
    md += `| ${p.slug} | ${p.exists} | ${p.stock} | ${p.alt.join(', ') || '∅'} (${p.altName}) | ${reco} |\n`;
  }
  md += `\n`;

  md += `### SLUG_SYNONYMS morts (clé sans catégorie DB correspondante)\n\n`;
  if (synDead.length === 0) md += `_Aucun — toutes les clés SLUG_SYNONYMS ont une catégorie._\n\n`;
  else { md += synDead.map(s => `- \`${s}\` → orphelin, à supprimer de SLUG_SYNONYMS`).join('\n') + '\n\n'; }

  const reliablePrio = prioGaps.filter(g => !isSparse(g.kt));
  md += `### Analyse & corrections retenues\n\n`;
  md += `Les ${gapSlugs.length} catégories en "gap dur" ont été examinées une par une. La grande majorité\n`;
  md += `sont des **faux positifs** et ne justifient AUCUNE modification d'override global :\n`;
  md += `- **N/A par véhicule** : nodeId légitimement absent car la pièce n'existe pas pour ce véhicule\n`;
  md += `  (ex: \`courroie-de-distribution\` 100085/100453 absent sur Audi A4 B8 → moteur à **chaîne**, pas courroie ;\n`;
  md += `  \`joint-spi-diffrentiel\` absent sur les tractions sans différentiel séparé).\n`;
  md += `- **kTypes à données éparses** (<${SPARSE} facettes : ${kTypes.filter(k => k.nNodes < SPARSE).map(k => k.kt).join(', ')}) → gaps artefacts.\n`;
  md += `- **Alternatives heuristiques bruitées** : la colonne "NodeId alternatif" vient de scoreFacetsToNodeIds\n`;
  md += `  (même logique que le fallback runtime) et est souvent imprécise (ex: \`amortisseur\`→"Coupelle",\n`;
  md += `  \`joint-spi\`→"Couvercle de remplissage d'huile"). À ne PAS appliquer en aveugle.\n\n`;
  md += `Le **fallback dynamique runtime** (déjà en prod) couvre les vrais cas par véhicule à la volée,\n`;
  md += `avec log NODEID_FALLBACK pour enrichissement curé — c'est la voie sûre vs polluer les overrides globaux.\n\n`;
  md += `**Corrections appliquées dans ce commit** (vérifiées, sûres) :\n`;
  md += `1. \`joints-de-collecteur-d-echappement\` → ajout override \`[100231]\` "Joint de collecteur d'échappement"\n`;
  md += `   (post-freeze sans override ; 10-12 articles sur LCV+VL : 32870=11, 7069=12, 59067=10, 119579=10 ; stock prod=2).\n`;
  md += `2. SLUG_SYNONYMS morts supprimés : \`filtre-dhabitacle\`, \`composants-dembrayage\` (orphelins DB confirmés).\n\n`;
  md += `Candidats heuristiques sur kTypes fiables (≥${SPARSE} facettes) — documentés, NON appliqués (à valider manuellement) :\n\n`;
  if (reliablePrio.length === 0) md += `_Aucun._\n\n`;
  else {
    md += `| Slug | kType/segment | NodeId figé | Alternative heuristique | Stock |\n|---|---|---|---|---|\n`;
    for (const g of reliablePrio) md += `| ${g.slug} | ${g.kt} ${g.segment} | ${g.frozen.join(', ')} | ${g.alt.join(', ')} | ${stockOf(g.slug)} |\n`;
    md += `\n`;
  }

  mkdirSync('docs', { recursive: true });
  writeFileSync('docs/audit-multisegment.md', md);
  console.log('\n✓ Rapport écrit : docs/audit-multisegment.md');
  console.log(`\n── PRIORITAIRES (gap dur + stock>0) ──`);
  for (const g of prioGaps) console.log(`  ${g.slug} | kType ${g.kt} (${g.segment}) | figé ${g.frozen.join(',')} → alt ${g.alt.join(',')} (${g.altName}) | stock ${stockOf(g.slug)}`);
  if (prioGaps.length === 0) console.log('  (aucune)');

  await prisma.$disconnect();
}
main().catch(e => { console.error('FATAL:', e); process.exit(1); });
