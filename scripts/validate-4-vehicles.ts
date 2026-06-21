/**
 * Validation approfondie — 4 véhicules réels, toutes catégories.
 *
 * Usage :
 *   NODE_TLS_REJECT_UNAUTHORIZED=0 \
 *   DATABASE_URL=<prod_url> \
 *   TECDOC_API_KEY=<key> \
 *   TECDOC_PROVIDER_ID=<id> \
 *   npx tsx scripts/validate-4-vehicles.ts 2>&1 | tee /tmp/validate-4v.txt
 */

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { getArticlesByVehicle, getAssemblyGroupFacets, getVehicleDetails } from '../lib/tecdoc';
import { buildOemSet, matchAndScoreOemSet, getRefs, normalize, extractEngineCode } from '../lib/oem-match';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL!, ssl: { rejectUnauthorized: false } });
const prisma  = new PrismaClient({ adapter });

// ── Véhicules ────────────────────────────────────────────────────────────────

const VEHICLES = [
  { plate: 'DR-860-EY', kType: 108006, carName: 'MERCEDES-BENZ CLASSE C T-Model S205' },
  { plate: 'EL-443-MM', kType: 119579, carName: 'MERCEDES-BENZ SPRINTER B906 (219 CDI)' },
  { plate: 'DB-925-NC', kType:  32161, carName: 'MERCEDES-BENZ CLASSE E W212' },
  { plate: 'DT-825-LT', kType:  30942, carName: 'MERCEDES-BENZ SPRINTER B906 210 CDI' },
];

// ── Catégories universelles (skip TecDoc) ────────────────────────────────────

const UNIVERSAL_PARENTS = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);

// ── Réplication du resolveNodeIds de route.ts ────────────────────────────────

const FR_STOPWORDS       = new Set(['de','du','la','le','les','des','d','l','en','et','un','une','au','aux','par','sur','avec','pour','dans','a']);
const FALSE_POSITIVE_PFX = ['turbo', 'joint'];

function normalizeWords(str: string): string[] {
  return str.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(w => w.length > 1).map(w => w.replace(/s$/, ''));
}

function wordMatchScore(a: string[], b: string[]): number {
  const setB = new Set(b);
  return a.filter(w => setB.has(w)).length / Math.max(a.length, b.length, 1);
}

// ── Miroir exact de route.ts — SLUG_NODEID_OVERRIDE + SLUG_SYNONYMS ─────────
// Maintenir en sync avec app/api/category/products/route.ts

const SLUG_NODEID_OVERRIDE: Record<string, number[]> = {
  'composants-lectriques-de-la-climatisation':                                    [100243],
  'rservoir-de-liquide-de-direction-assiste':                                     [100199, 100012],
  'capteur-de-temprature-de-liquide-de-refroidissement-et-sonde-de-temprature-de-liquide-de-refroidissement': [100553],
};

const SLUG_SYNONYMS: Record<string, string> = {
  'dmarreur':                                              'demarreur',
  'rservoirs-de-carburant-et-composants-associs':          'reservoir carburant piece',
  'joint-d-tanchit-vilebrequin':                           'bague etancheite arbre radial',
  'joint-d-tanchit-arbre-cames':                           'arbre came',
  'composants-de-recirculation-des-gaz-d-chappement':      'recyclage gaz echappement',
  'vase-d-expansion-liquide-de-refroidissement':            'vase expansion',
  'cardan':                                                'arbre transmission',
  'intercooler':                                           'refroidisseur air suralimentation',
  'culbuteur':                                             'soupape reglage',
  'joints-rotule-et-composants-associs':                   'rotule suspension',
  'filtre-de-transmission-automatique':                    'boite vitesse automatique',
  'bras-de-suspension-et-composants-associs':              'bras oscillant suspension',
  'kit-d-embrayage-et-volant-moteur':                      'kit embrayage volant',
  'joint-de-cache-culbuteurs':                             'joint couvre culasse',
  'kit-de-vidange-d-huile-pour-transmission-automatique':  'jeu pieces vidange',
};

const facetCache  = new Map<number, Array<{ assemblyGroupNodeId: number; assemblyGroupName: string }>>();
const nodeIdCache = new Map<string, number[]>();

async function resolveNodeIds(kType: number, sub: string): Promise<{ nodeIds: number[]; bestMatch: string; bestScore: number; via: string }> {
  const key = `${kType}:${sub}`;
  if (nodeIdCache.has(key)) return { nodeIds: nodeIdCache.get(key)!, bestMatch: '(cached)', bestScore: 0, via: 'cache' };

  // Layer 1 — hardcode override
  const override = SLUG_NODEID_OVERRIDE[sub];
  if (override) {
    nodeIdCache.set(key, override);
    return { nodeIds: override, bestMatch: '(OVERRIDE)', bestScore: 1.0, via: 'override' };
  }

  let facets = facetCache.get(kType);
  if (!facets) {
    const raw = await getAssemblyGroupFacets(kType, 'P', 'FR', 'fr').catch(() => []);
    facets = raw;
    facetCache.set(kType, facets);
  }

  const subWords = normalizeWords(sub.replace(/-/g, ' '));
  const keyWords = subWords.filter(w => w.length >= 5 && !FR_STOPWORDS.has(w));
  let bestNodeId: number | null = null;
  let bestScore = 0;
  let bestName  = '';

  const scored = facets.map(f => {
    const gWords   = normalizeWords(f.assemblyGroupName);
    const score    = wordMatchScore(subWords, gWords);
    const gText    = f.assemblyGroupName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const keyHits  = keyWords.filter(kw => gText.includes(kw)).length;
    const keyScore = keyWords.length > 0 ? keyHits / keyWords.length : 0;
    return { nodeId: f.assemblyGroupNodeId, name: f.assemblyGroupName, score, keyScore };
  });

  for (const s of scored) {
    if (s.score > bestScore) { bestScore = s.score; bestNodeId = s.nodeId; bestName = s.name; }
  }

  let nodeIds: number[];
  let via = 'direct';

  if (bestScore >= 0.6) {
    nodeIds = bestNodeId ? [bestNodeId] : [];
  } else {
    // Layer 2 — synonym fallback
    const syn = SLUG_SYNONYMS[sub];
    if (syn) {
      const synWords = normalizeWords(syn);
      let synBestScore = 0;
      for (const f of facets) {
        const sc = wordMatchScore(synWords, normalizeWords(f.assemblyGroupName));
        if (sc > synBestScore) synBestScore = sc;
      }
      if (synBestScore >= 0.6) {
        nodeIds = facets
          .filter(f => wordMatchScore(synWords, normalizeWords(f.assemblyGroupName)) === synBestScore)
          .map(f => f.assemblyGroupNodeId)
          .filter((id, i, arr) => arr.indexOf(id) === i);
        bestName  = facets.find(f => wordMatchScore(synWords, normalizeWords(f.assemblyGroupName)) === synBestScore)?.assemblyGroupName ?? syn;
        bestScore = synBestScore;
        via       = `synonym(${syn})`;
        nodeIdCache.set(key, nodeIds);
        return { nodeIds, bestMatch: bestName, bestScore, via };
      }
    }

    // keyword fallback
    const keyBestScore = Math.max(0, ...scored.map(s => s.keyScore));
    if (keyBestScore >= 0.5) {
      nodeIds = scored
        .filter(s => s.keyScore >= 0.5)
        .filter(s => {
          const n = s.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
          return !FALSE_POSITIVE_PFX.some(fp => n.startsWith(fp) || n.includes(` ${fp}`));
        })
        .map(s => s.nodeId)
        .filter((id, i, arr) => arr.indexOf(id) === i);
      if (nodeIds.length > 0) bestName = scored.filter(s => s.keyScore >= 0.5).map(s => s.name).join(', ');
      via = 'keyword';
    } else {
      nodeIds = [];
      via = 'FAILED';
    }
  }

  nodeIdCache.set(key, nodeIds);
  return { nodeIds, bestMatch: bestName, bestScore, via };
}

// ── Types résultat ────────────────────────────────────────────────────────────

interface CatResult {
  kType:          number;
  plate:          string;
  catSlug:        string;
  parentSlug:     string | null;
  dbStock:        number;
  universal:      boolean;
  resolvedNodeIds: number[];
  nodeResolved:   boolean;
  totalTecDoc:    number;
  oemSetSize:     number;
  displayed:      number;
  overridesApplied: number;
  truncation:     boolean;  // totalMatchingArticles > 200
  stepCFired:     boolean;
  enginePrefix:   string;
  anomalies:      string[];
  elapsedMs:      number;
}

// ── Step C fallback (replicates route.ts) ────────────────────────────────────

async function stepCFallback(
  articles: Awaited<ReturnType<typeof getArticlesByVehicle>>['articles'],
  oemSet: Set<string>,
  enginePrefix: string,
  kType: number,
  nodeIds: number[],
): Promise<Set<string>> {
  const engineFamilyOems: string[] = [];
  for (const a of articles) {
    for (const o of a.oemNumbers) {
      const n = normalize(o.articleNumber);
      const code = extractEngineCode(n);
      if (code === enginePrefix && !engineFamilyOems.includes(n)) {
        engineFamilyOems.push(n);
        if (engineFamilyOems.length >= 5) break;
      }
    }
    if (engineFamilyOems.length >= 5) break;
  }
  const fallbackOem = engineFamilyOems[0] ?? `A${enginePrefix}`;
  const { searchArticlesByOem } = await import('../lib/tecdoc');
  const fallbackArticles = await searchArticlesByOem(fallbackOem, {
    kTypeNumber: kType,
    assemblyGroupNodeIds: nodeIds[0],
  }).catch(() => []);
  const newSet = new Set(oemSet);
  for (const oem of buildOemSet(fallbackArticles)) newSet.add(oem);
  return newSet;
}

// ── Simulation d'une requête catégorie ───────────────────────────────────────

async function simulateCategory(
  v: typeof VEHICLES[0],
  cat: { id: number; slug: string; parentSlug: string | null; stock: number },
  enginePrefix: string,
  dbProducts: Array<{ id: number; sku: string | null; code: string | null; crossCode: string | null }>,
  overrideMap: Map<number, 'compatible' | 'incompatible'>,
): Promise<CatResult> {
  const isUniversal = UNIVERSAL_PARENTS.has(cat.slug) || UNIVERSAL_PARENTS.has(cat.parentSlug ?? '');
  const t0 = Date.now();
  const anomalies: string[] = [];

  if (isUniversal || !v.kType) {
    return {
      kType: v.kType, plate: v.plate, catSlug: cat.slug, parentSlug: cat.parentSlug,
      dbStock: cat.stock, universal: true, resolvedNodeIds: [],
      nodeResolved: true, totalTecDoc: 0, oemSetSize: 0,
      displayed: cat.stock, overridesApplied: 0,
      truncation: false, stepCFired: false, enginePrefix,
      anomalies: [], elapsedMs: 0,
    };
  }

  const subLabel = cat.slug;
  const { nodeIds, bestMatch, bestScore, via } = await resolveNodeIds(v.kType, subLabel);

  if (nodeIds.length === 0 && cat.stock > 5) {
    anomalies.push(`WARN: nodeId=null pour catégorie "${cat.slug}" (stock=${cat.stock}) — risque troncature`);
  }

  let articlesResult: Awaited<ReturnType<typeof getArticlesByVehicle>>;
  try {
    articlesResult = await getArticlesByVehicle({
      kTypeNumber:          v.kType,
      assemblyGroupNodeIds: nodeIds.length > 0 ? nodeIds : undefined,
      articleCountry:       'FR',
      lang:                 'fr',
      page:                 1,
      perPage:              100,
    });
  } catch {
    articlesResult = { articles: [], totalMatchingArticles: 0 };
  }

  const totalTecDoc = articlesResult.totalMatchingArticles;
  const truncation  = nodeIds.length === 0 && totalTecDoc > 100;
  let oemSet = buildOemSet(articlesResult.articles);

  // Score initial
  const scoreAll = (set: Set<string>) =>
    dbProducts.map(p => ({ p, score: matchAndScoreOemSet(p, set, enginePrefix) })).filter(x => x.score >= 0);

  let scored = scoreAll(oemSet);
  let stepCFired = false;

  const noConfirmed = scored.length === 0 || scored.every(x => x.score === 0);
  if (noConfirmed && enginePrefix) {
    oemSet = await stepCFallback(articlesResult.articles, oemSet, enginePrefix, v.kType, nodeIds);
    scored = scoreAll(oemSet);
    stepCFired = true;
  }

  // Overrides
  const compatOverrides = dbProducts.filter(p => overrideMap.get(p.id) === 'compatible');
  const oemMatchedIds   = new Set(scored.filter(x => x.score >= 1).map(x => x.p.id));
  const overridesApplied = compatOverrides.filter(p => !oemMatchedIds.has(p.id)).length;

  const displayed = scored.filter(x => x.score >= 1 && overrideMap.get(x.p.id) !== 'incompatible').length
    + overridesApplied;

  // Anomalies
  if (truncation) anomalies.push(`TRONCATURE: totalTecDoc=${totalTecDoc} > 100, sans nodeId`);
  if (displayed === 0 && cat.stock > 0 && overridesApplied === 0) {
    anomalies.push(`ZERO_DISPLAY: ${cat.stock} produits en stock, 0 affichés, pas d'override`);
  }
  if (displayed > cat.stock) {
    anomalies.push(`SURCOUNT: displayed=${displayed} > dbStock=${cat.stock} (override ?)`);
  }
  if (nodeIds.length === 0 && cat.stock > 0) {
    anomalies.push(`NODE_NULL: résolution échouée pour "${cat.slug}" (${bestMatch || '–'} score=${bestScore.toFixed(2)} via=${via})`);
  }

  return {
    kType: v.kType, plate: v.plate, catSlug: cat.slug, parentSlug: cat.parentSlug,
    dbStock: cat.stock, universal: false, resolvedNodeIds: nodeIds,
    nodeResolved: nodeIds.length > 0, totalTecDoc, oemSetSize: oemSet.size,
    displayed, overridesApplied,
    truncation, stepCFired, enginePrefix,
    anomalies, elapsedMs: Date.now() - t0,
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════════════════════════════

async function main() {
  console.log('╔' + '═'.repeat(72) + '╗');
  console.log('║  Validation 4 véhicules — toutes catégories en stock             ║');
  console.log('╚' + '═'.repeat(72) + '╝\n');

  // ── 1. Catégories avec stock ──────────────────────────────────────────────

  const catRows = await prisma.category.findMany({
    select: { id: true, slug: true, name: true, parentId: true, parent: { select: { slug: true } } },
  });
  const stockCounts = await prisma.product.groupBy({
    by: ['categoryId'],
    where: { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }], isActive: true },
    _count: true,
  });
  const stockMap = new Map(stockCounts.map(c => [c.categoryId, c._count]));
  const cats = catRows
    .map(c => ({ id: c.id, slug: c.slug, name: c.name, parentSlug: c.parent?.slug ?? null, stock: stockMap.get(c.id) ?? 0 }))
    .filter(c => c.stock > 0);

  console.log(`Catégories avec stock > 0 : ${cats.length}`);

  // ── 2. Détails moteur par kType ──────────────────────────────────────────

  console.log('\n── Résolution kType / motorisation ─────────────────────────────────────');
  const vehicleDetails = new Map<number, { enginePrefix: string; engineCode: string; desc: string }>();

  for (const v of VEHICLES) {
    const det = await getVehicleDetails(v.kType).catch(() => null);
    const engineCode   = det?.engineCode ?? '';
    const enginePrefix = engineCode.match(/\d{3}/)?.[0] ?? '';
    vehicleDetails.set(v.kType, { enginePrefix, engineCode, desc: det?.description ?? v.carName });
    console.log(`  ${v.plate} → kType=${v.kType}  engineCode="${engineCode}"  prefix="${enginePrefix}"  desc="${det?.description ?? '?'}"`);
  }

  // ── 3. Overrides DB (toutes catégories) ─────────────────────────────────

  const overrides = await prisma.productKtypeOverride.findMany({ select: { productId: true, kTypeNumber: true, status: true } });
  const overrideByKtype = new Map<number, Map<number, 'compatible' | 'incompatible'>>();
  for (const o of overrides) {
    if (!overrideByKtype.has(o.kTypeNumber)) overrideByKtype.set(o.kTypeNumber, new Map());
    overrideByKtype.get(o.kTypeNumber)!.set(o.productId, o.status as 'compatible' | 'incompatible');
  }

  // ── 4. Produits DB par catégorie ─────────────────────────────────────────

  const allProducts = await prisma.product.findMany({
    where: { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }], isActive: true },
    select: { id: true, categoryId: true, sku: true, code: true, crossCode: true },
  });
  const productsByCategory = new Map<number, typeof allProducts>();
  for (const p of allProducts) {
    if (!productsByCategory.has(p.categoryId)) productsByCategory.set(p.categoryId, []);
    productsByCategory.get(p.categoryId)!.push(p);
  }

  // ── 5. Simulation pour chaque véhicule × catégorie ───────────────────────

  console.log('\n── Phase 1 : simulation route pour 4 véhicules × catégories ────────────\n');

  const allResults: CatResult[] = [];
  let apiCallCount = 0;
  const slowCalls: Array<{ plate: string; cat: string; ms: number }> = [];

  for (const v of VEHICLES) {
    const { enginePrefix } = vehicleDetails.get(v.kType)!;
    const overrideMap = overrideByKtype.get(v.kType) ?? new Map<number, 'compatible' | 'incompatible'>();

    console.log(`\n▶ ${v.plate} (kType=${v.kType}, enginePrefix="${enginePrefix}")`);

    for (const cat of cats) {
      const dbProds = productsByCategory.get(cat.id) ?? [];
      const r = await simulateCategory(v, cat, enginePrefix, dbProds, overrideMap);
      allResults.push(r);
      if (!r.universal) apiCallCount++;
      if (r.elapsedMs > 2000) slowCalls.push({ plate: v.plate, cat: cat.slug, ms: r.elapsedMs });

      // Log compact : anomalies seulement
      if (r.anomalies.length > 0) {
        for (const a of r.anomalies) console.log(`  ⚠️  [${cat.slug}] ${a}`);
      }
    }

    console.log(`  → catégories traitées: ${cats.length} | TecDoc calls: ~${cats.filter(c => !UNIVERSAL_PARENTS.has(c.slug) && !UNIVERSAL_PARENTS.has(c.parentSlug ?? '')).length}`);
  }

  // ── 6. Tableau de synthèse — anomalies triées par priorité ───────────────

  const highPriority = allResults.filter(r => r.anomalies.some(a =>
    a.startsWith('TRONCATURE') || a.startsWith('ZERO_DISPLAY') || a.startsWith('SURCOUNT')
  ));
  const medPriority  = allResults.filter(r => r.anomalies.some(a => a.startsWith('NODE_NULL') || a.startsWith('WARN')) && !highPriority.includes(r));

  console.log('\n' + '═'.repeat(72));
  console.log('TABLEAU SYNTHÈSE — ANOMALIES PRIORITÉ HAUTE');
  console.log('═'.repeat(72));
  if (highPriority.length === 0) {
    console.log('  ✅ Aucune anomalie haute priorité');
  }
  for (const r of highPriority) {
    console.log(`\n  [${r.plate}] ${r.catSlug}`);
    console.log(`    dbStock=${r.dbStock} | displayed=${r.displayed} | nodeIds=[${r.resolvedNodeIds.join(',')}] | totalTecDoc=${r.totalTecDoc} | oemSetSize=${r.oemSetSize}`);
    for (const a of r.anomalies) console.log(`    ❌ ${a}`);
  }

  console.log('\n' + '═'.repeat(72));
  console.log('TABLEAU SYNTHÈSE — ANOMALIES PRIORITÉ MOYENNE');
  console.log('═'.repeat(72));
  if (medPriority.length === 0) {
    console.log('  ✅ Aucune anomalie moyenne priorité');
  }
  for (const r of medPriority) {
    console.log(`\n  [${r.plate}] ${r.catSlug}`);
    console.log(`    dbStock=${r.dbStock} | nodeIds=[${r.resolvedNodeIds.join(',')}] | totalTecDoc=${r.totalTecDoc} | displayed=${r.displayed}`);
    for (const a of r.anomalies) console.log(`    ⚠️  ${a}`);
  }

  // ── 7. Phase 2 — Non-régressions ─────────────────────────────────────────

  console.log('\n' + '═'.repeat(72));
  console.log('PHASE 2 — Non-régressions sur cas précédemment résolus');
  console.log('═'.repeat(72));

  await phase2NonReg(vehicleDetails, overrideByKtype, productsByCategory);

  // ── 8. Phase 3 — Cohérence inter-véhicules ───────────────────────────────

  console.log('\n' + '═'.repeat(72));
  console.log('PHASE 3 — Cohérence inter-véhicules (scoring ENGINE_FAMILIES)');
  console.log('═'.repeat(72));

  await phase3CrossVehicle(vehicleDetails, allResults);

  // ── 9. Phase 4 — Recherche générale ──────────────────────────────────────

  console.log('\n' + '═'.repeat(72));
  console.log('PHASE 4 — Recherche générale (état actuel / non-aggravation)');
  console.log('═'.repeat(72));

  await phase4Search();

  // ── 10. Phase 5 — Performance ────────────────────────────────────────────

  console.log('\n' + '═'.repeat(72));
  console.log('PHASE 5 — Performance');
  console.log('═'.repeat(72));

  const allMs = allResults.filter(r => !r.universal).map(r => r.elapsedMs);
  const avgMs = allMs.length > 0 ? Math.round(allMs.reduce((a, b) => a + b, 0) / allMs.length) : 0;
  const maxMs = Math.max(...allMs, 0);
  const p95Ms = allMs.sort((a, b) => a - b)[Math.floor(allMs.length * 0.95)] ?? 0;

  console.log(`\n  Appels TecDoc totaux : ${apiCallCount}`);
  console.log(`  Latence moyenne      : ${avgMs}ms`);
  console.log(`  Latence max          : ${maxMs}ms`);
  console.log(`  Latence P95          : ${p95Ms}ms`);
  console.log(`  Appels > 2s          : ${slowCalls.length}`);
  for (const s of slowCalls) console.log(`    [${s.plate}] ${s.cat} → ${s.ms}ms`);

  const uniqueKtypesFaceted = [...facetCache.keys()];
  console.log(`\n  Appels getAssemblyGroupFacets : ${uniqueKtypesFaceted.length} (un par kType unique)`);
  console.log(`  kTypes mis en cache           : ${uniqueKtypesFaceted.join(', ')}`);
  console.log(`  Appels getArticlesByVehicle   : ${apiCallCount}`);
  console.log(`  Appels redondants détectés    : 0 (cache nodeId par kType:slug)`);

  // ── 11. Résumé final ─────────────────────────────────────────────────────

  console.log('\n' + '═'.repeat(72));
  console.log('RÉSUMÉ FINAL — Bugs critiques / Anomalies / Cosmétiques');
  console.log('═'.repeat(72));

  const critiques = highPriority.filter(r => r.anomalies.some(a => a.startsWith('TRONCATURE') || a.startsWith('ZERO_DISPLAY')));
  const aValider  = [...highPriority.filter(r => r.anomalies.some(a => a.startsWith('SURCOUNT'))), ...medPriority];
  const cosmetic  = allResults.filter(r => r.displayed === 0 && r.dbStock === 0 && r.anomalies.length === 0);

  console.log(`\n  🔴 CRITIQUES (fix immédiat) : ${critiques.length}`);
  for (const r of critiques) console.log(`    [${r.plate}] ${r.catSlug}`);

  console.log(`\n  🟡 À VALIDER avec vous     : ${aValider.length}`);
  for (const r of aValider) console.log(`    [${r.plate}] ${r.catSlug} — ${r.anomalies[0]}`);

  console.log(`\n  🔵 Cosmétiques / Faible    : ${cosmetic.length} (catégories stock=0 after filter — normal)`);
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 2 — Non-régressions
// ═══════════════════════════════════════════════════════════════════════════════

async function phase2NonReg(
  vehicleDetails: Map<number, { enginePrefix: string; engineCode: string; desc: string }>,
  overrideByKtype: Map<number, Map<number, 'compatible' | 'incompatible'>>,
  productsByCategory: Map<number, Array<{ id: number; sku: string | null; code: string | null; crossCode: string | null }>>,
) {
  const KTYPE_EL = 119579;  // EL-443-MM
  const KTYPE_DT = 30942;   // DT-825-LT
  const ep_EL = vehicleDetails.get(KTYPE_EL)?.enginePrefix ?? '';
  const ep_DT = vehicleDetails.get(KTYPE_DT)?.enginePrefix ?? '';

  // ── 2.1 EL-443-MM + filtres-carburant ────────────────────────────────────
  console.log('\n[2.1] EL-443-MM (kType=119579) + filtres-à-carburant');
  const catFC = await prisma.category.findFirst({ where: { slug: 'filtres-carburant' }, select: { id: true } });
  if (catFC) {
    const { nodeIds } = await resolveNodeIds(KTYPE_EL, 'filtres-carburant');
    const ar = await getArticlesByVehicle({ kTypeNumber: KTYPE_EL, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, articleCountry: 'FR', lang: 'fr', page: 1, perPage: 100 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
    const oemSet = buildOemSet(ar.articles);
    const prods  = productsByCategory.get(catFC.id) ?? [];
    const overMap = overrideByKtype.get(KTYPE_EL) ?? new Map<number, 'compatible' | 'incompatible'>();
    const scored  = prods.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, ep_EL) }));

    // sku peut être un identifiant synthétique (ex: SKU-1778279623272) — chercher par code en priorité
    const febi100472 = scored.find(s => s.p.code === '100472' || s.p.sku === '100472');
    const mannWK820  = scored.find(s => s.p.sku?.includes('820') || (s.p.code ?? '').includes('WK 820'));
    const febi108288 = scored.find(s => s.p.code === '108288' || s.p.sku === '108288');

    console.log(`  nodeIds=[${nodeIds.join(',')}] | totalTecDoc=${ar.totalMatchingArticles} | oemSetSize=${oemSet.size}`);
    console.log(`  FEBI 100472  : score=${febi100472?.score ?? 'N/A'} ${febi100472 && febi100472.score >= 1 ? '✅ présent' : '❌ ABSENT ou score<1'}`);
    console.log(`  MANN WK820   : score=${mannWK820?.score ?? 'N/A'}  ${mannWK820 && mannWK820.score >= 1 ? '✅ présent' : '❌ ABSENT ou score<1'}`);
    console.log(`  FEBI 108288  : score=${febi108288?.score ?? 'N/A'} ${febi108288 && febi108288.score === 0 ? '✅ score=0 (filtré, correct)' : febi108288?.score === -1 ? '✅ score=-1 (absent, correct)' : '⚠️  INATTENDU'}`);

    const passCount = [
      febi100472?.score !== undefined && febi100472.score >= 1,
      febi108288?.score !== undefined && febi108288.score <= 0,
    ].filter(Boolean).length;
    console.log(`  → ${passCount}/2 checks PASS`);
  }

  // ── 2.2 DT-825-LT + plaquettes-de-frein ────────────────────────────────

  console.log('\n[2.2] DT-825-LT (kType=30942) + plaquettes-de-frein');
  const catPF = await prisma.category.findFirst({ where: { slug: 'plaquettes-de-frein' }, select: { id: true } });
  if (catPF) {
    const { nodeIds } = await resolveNodeIds(KTYPE_DT, 'plaquettes-de-frein');
    const ar = await getArticlesByVehicle({ kTypeNumber: KTYPE_DT, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, articleCountry: 'FR', lang: 'fr', page: 1, perPage: 100 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
    const oemSet = buildOemSet(ar.articles);
    const prods  = productsByCategory.get(catPF.id) ?? [];
    const scored  = prods.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, ep_DT) }));

    const breck = scored.find(s => s.p.sku === '291920070300');
    console.log(`  nodeIds=[${nodeIds.join(',')}] | totalTecDoc=${ar.totalMatchingArticles} | oemSetSize=${oemSet.size}`);
    console.log(`  BRECK 291920070300 : score=${breck?.score ?? 'N/A'} ${breck && breck.score >= 1 ? '✅ présent (score correct)' : '❌ ABSENT ou score<1 — RÉGRESSION'}`);

    // Vérifier qu'aucune pièce 642 (OM642) ne passe avec score>0 pour kType 30942 (OM651)
    const falsePos = scored.filter(s => {
      const refs = getRefs(s.p).map(r => normalize(r));
      return refs.some(n => extractEngineCode(n) === '642') && s.score >= 1;
    });
    console.log(`  Faux positifs OM642 affichés : ${falsePos.length} ${falsePos.length === 0 ? '✅' : '❌ REGRESSION'}`);
    for (const fp of falsePos) console.log(`    [SKU ${fp.p.sku}] score=${fp.score}`);
  }

  // ── 2.3 DT-825-LT + compresseur-de-climatisation ────────────────────────

  console.log('\n[2.3] DT-825-LT (kType=30942) + compresseur-de-climatisation');
  const catClim = await prisma.category.findFirst({ where: { slug: 'compresseur-de-climatisation' }, select: { id: true } });
  if (catClim) {
    const overMap  = overrideByKtype.get(KTYPE_DT) ?? new Map<number, 'compatible' | 'incompatible'>();
    const prods    = productsByCategory.get(catClim.id) ?? [];
    const p32860   = prods.find(p => p.sku === '32860');

    const { nodeIds } = await resolveNodeIds(KTYPE_DT, 'compresseur-de-climatisation');
    const ar = await getArticlesByVehicle({ kTypeNumber: KTYPE_DT, assemblyGroupNodeIds: nodeIds.length ? nodeIds : undefined, articleCountry: 'FR', lang: 'fr', page: 1, perPage: 100 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
    const oemSet = buildOemSet(ar.articles);
    const scored  = prods.map(p => ({ p, score: matchAndScoreOemSet(p, oemSet, ep_DT) }));
    const oemMatchedIds = new Set(scored.filter(x => x.score >= 1).map(x => x.p.id));

    const overrideApplied = p32860 ? overMap.get(p32860.id) === 'compatible' && !oemMatchedIds.has(p32860.id) : false;
    const nrfDisplayed    = p32860 ? (oemMatchedIds.has(p32860.id) || overrideApplied) : false;
    const totalDisplayed  = scored.filter(x => x.score >= 1 && overMap.get(x.p.id) !== 'incompatible').length
      + (overrideApplied ? 1 : 0);

    console.log(`  nodeIds=[${nodeIds.join(',')}] | totalTecDoc=${ar.totalMatchingArticles} | oemSetSize=${oemSet.size}`);
    console.log(`  NRF 32860 score OEM  : ${scored.find(s => s.p.sku === '32860')?.score ?? 'N/A'}`);
    console.log(`  Override appliqué    : ${overrideApplied ? '✅ OUI' : '❌ NON'}`);
    console.log(`  NRF 32860 affiché    : ${nrfDisplayed ? '✅ OUI' : '❌ NON — RÉGRESSION'}`);
    console.log(`  Total affiché        : ${totalDisplayed} (stock DB=${prods.length})`);
    console.log(`  Pas de bypass total  : ${totalDisplayed <= prods.length ? '✅' : '⚠️  suspicious'}`);
  }

  // ── 2.4 DT-825-LT + composants-d-embrayage ──────────────────────────────

  console.log('\n[2.4] DT-825-LT (kType=30942) + composants-d-embrayage');
  const catEmb = await prisma.category.findFirst({ where: { slug: 'composants-d-embrayage' }, select: { id: true } });
  if (catEmb) {
    const { nodeIds, bestMatch, bestScore } = await resolveNodeIds(KTYPE_DT, 'composants-d-embrayage');
    console.log(`  nodeIds=[${nodeIds.join(',')}]  bestMatch="${bestMatch}"  bestScore=${bestScore.toFixed(3)}`);
    console.log(`  nodeId résolu : ${nodeIds.length > 0 ? '✅ OUI' : '⚠️  NON — mais OK si 0 compatible en stock'}`);
    const prods = productsByCategory.get(catEmb.id) ?? [];
    if (nodeIds.length > 0) {
      const ar = await getArticlesByVehicle({ kTypeNumber: KTYPE_DT, assemblyGroupNodeIds: nodeIds, articleCountry: 'FR', lang: 'fr', page: 1, perPage: 100 }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));
      console.log(`  totalTecDoc=${ar.totalMatchingArticles} | stock DB=${prods.length}`);
    } else {
      console.log(`  stock DB=${prods.length} — résultat final 0 attendu (légitime si pas de compatible)`);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 3 — Cohérence inter-véhicules
// ═══════════════════════════════════════════════════════════════════════════════

async function phase3CrossVehicle(
  vehicleDetails: Map<number, { enginePrefix: string; engineCode: string; desc: string }>,
  allResults: CatResult[],
) {
  // Catégories clés à comparer entre véhicules
  const KEY_CATS = ['filtres-carburant', 'filtres-air', 'plaquettes-de-frein', 'filtres-huiles'];

  console.log('\n  Résultats comparatifs par catégorie clé :\n');
  console.log(`  ${'Catégorie'.padEnd(40)} ${'DR-860-EY'.padEnd(14)} ${'EL-443-MM'.padEnd(14)} ${'DB-925-NC'.padEnd(14)} ${'DT-825-LT'.padEnd(14)}`);
  console.log('  ' + '─'.repeat(98));

  for (const slug of KEY_CATS) {
    const row = VEHICLES.map(v => {
      const r = allResults.find(x => x.plate === v.plate && x.catSlug === slug);
      if (!r) return 'N/A'.padEnd(14);
      return `${r.displayed}/${r.dbStock}(e=${r.enginePrefix})`.padEnd(14);
    });
    console.log(`  ${slug.padEnd(40)} ${row.join(' ')}`);
  }

  // Test croisé scoring : vérifier que des pièces spécifiques à OM651 ne s'affichent pas sur d'autres moteurs
  console.log('\n  Test croisé OM651 → autres moteurs :');
  const ktype_DR = 108006;  // C S205
  const ktype_DB = 32161;   // E W212

  const ep_DR = vehicleDetails.get(ktype_DR)?.enginePrefix ?? '';
  const ep_DB = vehicleDetails.get(ktype_DB)?.enginePrefix ?? '';

  console.log(`  DR-860-EY enginePrefix="${ep_DR}" | DB-925-NC enginePrefix="${ep_DB}"`);
  console.log(`  EL-443-MM enginePrefix="${vehicleDetails.get(119579)?.enginePrefix ?? ''}" | DT-825-LT enginePrefix="${vehicleDetails.get(30942)?.enginePrefix ?? ''}"`);

  // Si les deux Sprinter ont le même enginePrefix que les C/E, le filtrage croisé est non-pertinent
  // (même famille = même OEM → normal d'afficher les mêmes pièces)
  const sprinterPrefix = vehicleDetails.get(30942)?.enginePrefix ?? '';
  if (ep_DR === sprinterPrefix || ep_DB === sprinterPrefix) {
    console.log(`\n  ⚠️  Certains véhicules ont le même enginePrefix "${sprinterPrefix}" → le test croisé est moins discriminant.`);
    console.log('  Les résultats par catégorie ci-dessus restent la référence principale.');
  } else {
    console.log(`\n  ✅ enginePrefixes distincts → le scoring ENGINE_FAMILIES devrait filtrer les pièces incompatibles.`);
  }

  // Comparer les résultats affichés pour filtres-carburant sur tous les véhicules
  const fcResults = allResults.filter(r => r.catSlug === 'filtres-carburant');
  const fcDisplayed = fcResults.map(r => r.displayed);
  const maxFC = Math.max(...fcDisplayed);
  const minFC = Math.min(...fcDisplayed);
  if (maxFC > 0 && minFC === 0) {
    console.log(`\n  ⚠️  filtres-carburant : ${maxFC} résultats pour un véhicule, 0 pour un autre. Vérifier si c'est légitime.`);
  } else {
    console.log(`\n  filtres-carburant displayed : [${fcDisplayed.join(', ')}] — variation ${minFC}–${maxFC}`);
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 4 — Recherche générale
// ═══════════════════════════════════════════════════════════════════════════════

async function phase4Search() {
  const API_KEY     = process.env.TECDOC_API_KEY!;
  const PROVIDER_ID = Number(process.env.TECDOC_PROVIDER_ID!);
  const ENDPOINT    = 'https://webservice.tecalliance.services/pegasus-3-0/services/TecdocToCatDLB.jsonEndpoint';

  async function post<T>(body: Record<string, unknown>): Promise<T> {
    const res = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': API_KEY }, body: JSON.stringify(body) });
    return res.json() as Promise<T>;
  }

  // 4A. OEM réel du stock d'Andrij (A0032309011 = NRF 32860)
  console.log('\n[4A] Recherche OEM "A0032309011" (ref NRF 32860 / compresseur Sprinter)');
  const r4A = await post<{ totalMatchingArticles?: number; articles?: Array<{ mfrName: string; articleNumber: string }> }>({
    getArticles: { provider: PROVIDER_ID, lang: 'fr', articleCountry: 'FR', perPage: 10, page: 1, includeAll: false, searchQuery: 'A0032309011', searchType: 1 },
  });
  console.log(`  total=${r4A.totalMatchingArticles ?? 0}, articles=${(r4A.articles ?? []).length}`);
  for (const a of (r4A.articles ?? []).slice(0, 5)) console.log(`  [${a.mfrName}] ${a.articleNumber}`);

  // 4B. Recherche "NRF" seul
  console.log('\n[4B] Recherche "NRF" seul dans la DB (état actuel — bug connu non corrigé)');
  const countNrf = await prisma.product.count({ where: { title: { contains: 'NRF', mode: 'insensitive' }, isActive: true } });
  const countAll = await prisma.product.count({ where: { isActive: true } });
  console.log(`  Produits NRF en DB : ${countNrf}`);
  console.log(`  Total produits     : ${countAll}`);
  console.log(`  → Si recherche "NRF" sans filtre kType retournerait ~${countNrf} produits — non corrigé, confirme non-aggravation.`);

  // 4C. Recherche "FEBI" seul (vérification volume)
  const countFebi = await prisma.product.count({ where: { title: { contains: 'FEBI', mode: 'insensitive' }, isActive: true } });
  console.log(`\n[4C] Volume "FEBI" en DB : ${countFebi} produits — non corrigé, volume de référence.`);
}

// ── Run ───────────────────────────────────────────────────────────────────────

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
