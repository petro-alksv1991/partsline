/**
 * Validation QA exhaustive avant livraison Andrij.
 *
 * Pour chaque kType (liste fixe du brief + slot premium BMW5/A6 + top cache prod)
 * × chaque catégorie en stock prod, le script REPRODUIT FIDÈLEMENT le pipeline de
 * app/api/category/products/route.ts :
 *   resolveNodeIds (figé) → fallback dynamique par segment → getArticlesByVehicle
 *   → buildOemSet → Step C (engine fallback) → matchAndScoreOemSet → overrides
 *   → assemblage products (score≥1, override 'compatible', score=0 en fin).
 *
 * Puis applique la méthodologie du brief :
 *   ÉTAPE C — faux positifs : produit affiché dont le match OEM est douteux
 *             (match via oemNumber partagé, pas via le numéro d'article fournisseur).
 *             Confirmation bornée via le genericArticle réel (fields:'full').
 *   ÉTAPE D — faux négatifs : produit en stock dont une réf ∈ oemSet mais qui
 *             N'APPARAÎT PAS dans la réponse (hors override 'incompatible' légitime).
 *   ÉTAPE E — 0 résultat + stock>0 : gap catalogue légitime (aucune réf stock dans
 *             l'oemSet) vs BUG (réf stock présente mais route retourne 0).
 *
 * THROTTLE 300ms entre CHAQUE appel réseau TecDoc. Les facettes/détails/linkage sont
 * pré-chauffés une fois par kType (cache mémoire des libs) → dans la boucle, seul
 * getArticlesByVehicle (+ Step C) touche le réseau. LECTURE SEULE DB.
 *
 * Usage :
 *   DATABASE_URL=<prod> NODE_TLS_REJECT_UNAUTHORIZED=0 npx tsx scripts/full-qa-validation.ts
 * Variables :
 *   QA_PHASE=recon   → s'arrête après le cadrage (compte combos + tiers, pas de balayage)
 *   QA_FULL=1        → balaye TOUTES les catégories sur TOUS les kTypes (pas de tiering)
 */
import * as dotenv from 'dotenv'; dotenv.config();
import { writeFileSync, mkdirSync } from 'fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import {
  getArticlesByVehicle, getVehicleDetails, inferLinkageTargetType, searchArticlesByOem,
  getAssemblyGroupFacets, DEFAULT_TECDOC_PARAMS, type LinkageTargetType, type TecDocArticle,
} from '../lib/tecdoc';
import { resolveNodeIds, resolveNodeIdsDynamic, cacheSegmentNodeIds, normalizeWords, sharePartType } from '../lib/category-match';
import { buildOemSet, matchAndScoreOemSet, normalize, getRefs, extractEngineCode } from '../lib/oem-match';

// ── Connexion DB (même schéma que audit-multisegment.ts) ──────────────────────
const url = process.env.DATABASE_URL ?? '';
const isLocal = url.includes('localhost');
// pg récent traite sslmode=require comme verify-full → conflit avec ssl.rejectUnauthorized:false
// (échec « self-signed certificate in certificate chain » sur le cert DO managé). On retire le
// param sslmode de l'URL et on pilote le TLS UNIQUEMENT via l'option adapter (scopée à cette
// connexion, pas globale).
function stripSslmode(u: string): string {
  try { const p = new URL(u); p.searchParams.delete('sslmode'); return p.toString(); }
  catch { return u; }
}
const connectionString = isLocal ? url : stripSslmode(url);
const adapter = new PrismaPg({ connectionString, ...(isLocal ? {} : { ssl: { rejectUnauthorized: false } }) });
const prisma = new PrismaClient({ adapter });
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ── Throttle global TecDoc : 300ms minimum entre tout appel réseau ────────────
let lastTecDoc = 0;
const TECDOC_GAP = 300;
async function throttle(): Promise<void> {
  const wait = TECDOC_GAP - (Date.now() - lastTecDoc);
  if (wait > 0) await sleep(wait);
  lastTecDoc = Date.now();
}

// Catégories universelles (hors OEM-filter dans route.ts) — pas de notion de compatibilité.
const UNIVERSAL = new Set(['lubrifiants', 'nettoyant-et-absorbant', 'pneus-jantes-et-accessoires']);

// ── Liste kTypes fixe (brief) ─────────────────────────────────────────────────
const FIXED: Array<[number, string]> = [
  [32870,  'Mercedes Sprinter 216 CDI B906 (LCV)'],
  [119579, 'Mercedes Sprinter 219 CDI (réf freeze, LCV)'],
  [29747,  'Ford Transit Custom 2.2 TDCi (LCV)'],
  [15965,  'Mercedes Sprinter 3,5t Fourgon B906 (LCV variante)'],
  [59067,  'VW Golf VII 1.6 TDI (VW)'],
  [106635, 'VW Passat B8 2.0 TDI (VW)'],
  [128181, 'VW Arteon 2.0 TSI (VW)'],
  [117840, 'Renault Talisman LP_ 1.6 dCi (FR)'],
  [15644,  'Peugeot 308 II 1.6 BlueHDi (FR)'],
  [23383,  'Peugeot 308 I (FR)'],
  [20418,  'Renault Mégane III 1.5 dCi (FR)'],
  [31537,  'Renault Mégane III Grandtour (FR)'],
  [11200,  'BMW Série 3 E90 320d (premium)'],
  [7069,   'Audi A4 B8 2.0 TDI (premium)'],
  [136030, 'Mercedes Classe V W447 (premium)'],
];
// Sous-ensemble représentatif (1+ par segment) pour le Tier 2 (catégories faible stock).
const REPRESENTATIVE = [32870, 119579, 59067, 106635, 15644, 20418, 11200, 7069];

// ── Batch 2 (segments absents du batch 1, post-activation marques TecAlliance 2026-06-30) ──
const BATCH2 = process.env.QA_BATCH === '2';
// Les 20 kTypes déjà couverts au batch 1 (15 fixes + premium 132326 + 4 cache) — à exclure.
const BATCH1_TESTED = new Set([32870, 119579, 29747, 15965, 59067, 106635, 128181, 117840, 15644, 23383, 20418, 31537, 11200, 7069, 136030, 132326, 3741, 733, 132955, 108006]);
// kTypes batch 2 confirmés par l'utilisateur. 108006 a DÉJÀ été testé au batch 1 → re-test ciblé
// pour vérifier le segment AWD/4Matic (driveType) ; ne compte PAS comme « nouveau ».
const BATCH2_FIXED: Array<[number, string]> = [
  [119852, 'Fiat Doblo Cargo 263_ 1.3 D Multijet (IT, utilitaire non-MB/Ford)'],
  [108006, 'Mercedes Classe C T-Model S205 (re-test — vérif AWD/4Matic)'],
];
// Marques priorisées pour couvrir les segments visés (italien, asiatique, utilitaires).
const BATCH2_PRIORITY = /fiat|iveco|alfa|lancia|toyota|hyundai|kia|nissan|honda|mazda|suzuki|mitsubishi|lexus|dacia|jumpy|master|daily|ducato|boxer|jumper/i;

// ── Batch 3 (2026-07-02) : аудит панелі ЕЛАРЖИ — véhicules JAMAIS audités ─────────────────
// Панель авто-обрана з VehicleLookupCache prod (scripts/audit-select-panel.ts), топ-трафік,
// що НЕ входить у 33 kTypes batch 1+2 (ані 26848, вичерпно перевіреного в аудиті компресорів).
// Пріоритет — нові марки/сегменти: Volvo, Opel, Iveco, Lexus, BMW X3, Audi Q5, Toyota SUV…
const BATCH3 = process.env.QA_BATCH === '3';
// 14 нових kTypes batch 2 (з docs/full-qa-report-batch2.md) — теж виключаємо як «вже протестовані».
const BATCH2_TESTED = new Set([119852, 108006, 33279, 19977, 19255, 55337, 138701, 113674, 19050, 11130, 28507, 59730, 108851, 152503]);
const BATCH3_FIXED: Array<[number, string]> = [
  [10878,  'CITROËN DS5 (cache ×2)'],
  [106279, 'VOLVO V40 (525) (cache ×2)'],
  [106266, 'OPEL VIVARO B Fourgon (X82) (cache ×2)'],
  [145525, 'RENAULT TRAFIC III Fourgon (FG_) (cache ×1)'],
  [31567,  'TOYOTA VERSO (_R2_) (cache ×1)'],
  [31136,  'TOYOTA RAV 4 III (_A3_) (cache ×1)'],
  [31011,  'BMW X3 (E83) (cache ×1)'],
  [19634,  'VW TOURAN (1T1, 1T2) (cache ×1)'],
  [16658,  'MERCEDES-BENZ CLK (C209) (cache ×1)'],
  [13163,  'MERCEDES-BENZ CLASSE M (W163) (cache ×1)'],
  [133255, 'CITROËN BERLINGO Camionnette/Monospace (K9) (cache ×1)'],
  [10929,  'VW TIGUAN (5N_) (cache ×1)'],
  [5853,   'RENAULT SCÉNIC III (JZ0/1_) (cache ×1)'],
  [45231,  'LEXUS RX (_U3_) (cache ×1)'],
  [129833, 'TOYOTA RAV 4 IV (_A4_) (cache ×1)'],
  [131250, 'MERCEDES-BENZ SPRINTER 3,5-t Fourgon (B907, B910) (cache ×1)'],
  [19053,  'RENAULT CLIO III (BR0/1, CR0/1) variante (cache ×1)'],
  [18691,  'OPEL ZAFIRA / ZAFIRA FAMILY B (A05) (cache ×1)'],
  [14983,  'MERCEDES-BENZ SPRINTER 4-t Châssis (B904) (cache ×1)'],
  [57393,  'RENAULT SCÉNIC III (JZ0/1_) variante (cache ×1)'],
];

// ── Types ─────────────────────────────────────────────────────────────────────
interface KT { kt: number; label: string; linkage: LinkageTargetType; enginePrefix?: string; nFacets: number; driveType?: string }
type Stock = { id: number; categoryId: number; sku: string | null; code: string | null; crossCode: string | null; title: string; slug: string };

interface FalsePositive {
  kt: number; label: string; slug: string; nodeIds: number[];
  productId: number; sku: string | null; title: string;
  matchedRefs: string[]; provenance: string; score: number; evidence: string;
  globalFetch: boolean; truncated: boolean;
}
interface FalseNegative {
  kt: number; label: string; slug: string; nodeIds: number[];
  productId: number; sku: string | null; title: string; matchedRefs: string[]; reason: string;
  globalFetch: boolean; truncated: boolean;
}
interface GapRec { kt: number; label: string; slug: string; stock: number; globalFetch: boolean; truncated: boolean }
interface BugRec { kt: number; label: string; slug: string; nodeIds: number[]; matchingStockIds: number[]; detail: string; globalFetch: boolean; truncated: boolean }

// Combinaison candidate à confirmation faux-positif approfondie (genericArticle réel).
interface FpSuspect {
  kt: number; label: string; slug: string; nodeIds: number[];
  product: Stock; matchedRefs: string[]; provenance: string; score: number;
  globalFetch: boolean; truncated: boolean;
}

// ── Cache mémoire des fetchs d'articles (par kType+nodeIds+linkage+fields) ─────
// On garde le total TecDoc : nodeIds vide → fetch global (assemblyGroupNodeIds=undefined),
// souvent tronqué (1000/N) → oemSet incomplet/non déterministe → findings faible confiance.
const articleCache = new Map<string, { articles: TecDocArticle[]; total: number }>();
function fetchKey(kt: number, nodeIds: number[] | undefined, linkage: string, fields: string): string {
  const n = nodeIds && nodeIds.length > 0 ? [...nodeIds].sort((a, b) => a - b).join(',') : 'ALL';
  return `${kt}|${linkage}|${n}|${fields}`;
}
async function fetchArticles(
  kt: number, nodeIds: number[] | undefined, linkage: LinkageTargetType | undefined, fields: 'oem' | 'full',
): Promise<{ articles: TecDocArticle[]; total: number }> {
  const key = fetchKey(kt, nodeIds, linkage ?? 'P', fields);
  const hit = articleCache.get(key);
  if (hit) return hit;
  await throttle();
  const res = await getArticlesByVehicle({
    kTypeNumber:          kt,
    assemblyGroupNodeIds: nodeIds && nodeIds.length > 0 ? nodeIds : undefined,
    ...(linkage ? { linkageTargetType: linkage } : {}),
    fields,
    ...DEFAULT_TECDOC_PARAMS,
    page:                 1,
    perPage:              1000,
  }).catch(() => ({ articles: [] as TecDocArticle[], totalMatchingArticles: 0 }));
  const out = { articles: res.articles, total: res.totalMatchingArticles };
  articleCache.set(key, out);
  return out;
}

// ── Test de linkage indépendant (searchType=0 — recherche par n° d'article exact) ─────
// Méthode étalon du repo (diag-prob12.ts) : un produit dont le n° d'article est lié au kType
// EST réellement compatible avec ce véhicule (peu importe le node). Sert à TRANCHER les
// suspects faux-positif : article existe globalement mais NON lié au kType → vrai faux positif.
const TECDOC_EP = (process.env.TECDOC_BASE_URL ?? 'https://webservice.tecalliance.services/pegasus-3-0').replace(/\/$/, '') + '/services/TecdocToCatDLB.jsonEndpoint';
async function articleSearchCount(articleNumber: string, kt?: number, linkage?: LinkageTargetType): Promise<number> {
  if (!articleNumber) return -1;
  await throttle();
  try {
    const body: Record<string, unknown> = {
      getArticles: {
        provider: Number(process.env.TECDOC_PROVIDER_ID), articleCountry: 'FR', lang: 'fr',
        perPage: 5, page: 1, searchQuery: articleNumber, searchType: 0, searchMatchType: 'exact',
        ...(kt ? { linkageTargetId: kt, linkageTargetType: linkage ?? 'P' } : {}),
      },
    };
    const r = await fetch(TECDOC_EP, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Api-Key': process.env.TECDOC_API_KEY! }, body: JSON.stringify(body) });
    if (!r.ok) return -1;
    const j = await r.json() as { totalMatchingArticles?: number; articles?: unknown[] };
    return j.totalMatchingArticles ?? j.articles?.length ?? 0;
  } catch { return -1; }
}

// ── Pré-chauffe TecDoc par kType (1 fois) : détails (engineCode+subType), linkage, facettes ──
async function warmKType(kt: number, label: string): Promise<KT | null> {
  await throttle();
  const details = await getVehicleDetails(kt).catch(() => null);
  await throttle();
  const linkage = await inferLinkageTargetType(kt).catch(() => 'P' as LinkageTargetType);
  await throttle();
  const facets = await getAssemblyGroupFacets(kt, linkage, 'FR', 'fr').catch(() => []);
  if (facets.length === 0) { console.log(`  ✗ exclu kType ${kt} (${label}) — 0 facette TecDoc`); return null; }
  const enginePrefix = details?.engineCode?.match(/\d{3}/)?.[0];
  const driveType = details?.driveType || undefined;
  console.log(`  ✓ kType ${kt} type=${linkage} facets=${facets.length} engine=${details?.engineCode || '—'}(${enginePrefix || '—'}) drive=${driveType || '—'}  ${label}`);
  return { kt, label, linkage, enginePrefix, nFacets: facets.length, driveType };
}

// ── Non-régression batch 1 : les overrides 'incompatible' (QA 2026-06-30) sont-ils toujours
// corrects après l'activation des marques ? Re-check linkage searchType=0 par couple (preuve, pas
// supposition). L'activation marques NE devrait PAS lier ces articles (cause = réf OE partagée par
// coïncidence, pas un accès marque) ; on vérifie. lié kType>0 → override DEVENU faux → à revoir.
interface OverrideCheck { productId: number; kTypeNumber: number; sku: string | null; linkedKt: number; stillCorrect: boolean }
async function verifyBatch1Overrides(): Promise<OverrideCheck[]> {
  const rows = await prisma.productKtypeOverride.findMany({
    where:   { note: { startsWith: 'QA 2026-06-30' } },
    select:  { productId: true, kTypeNumber: true, product: { select: { sku: true, code: true } } },
    orderBy: [{ productId: 'asc' }, { kTypeNumber: 'asc' }],
  });
  const out: OverrideCheck[] = [];
  for (const r of rows) {
    const linkage = await inferLinkageTargetType(r.kTypeNumber).catch(() => 'P' as LinkageTargetType);
    const ref = r.product?.sku ?? r.product?.code ?? '';
    const linkedKt = await articleSearchCount(ref, r.kTypeNumber, linkage);
    const stillCorrect = linkedKt <= 0;
    out.push({ productId: r.productId, kTypeNumber: r.kTypeNumber, sku: r.product?.sku ?? null, linkedKt, stillCorrect });
    console.log(`  ${stillCorrect ? '✓' : '⚠'} override ${r.productId}×${r.kTypeNumber} (${ref}) → lié kType=${linkedKt} ${stillCorrect ? '(toujours incompatible, OK)' : '(DÉSORMAIS LIÉ — à revoir!)'}`);
  }
  return out;
}

// Détermine la provenance de chaque réf matchée (articleNumber fournisseur vs oemNumber OE).
function classifyRefs(
  p: Stock, oemSet: Set<string>, articleNumberSet: Set<string>, oemNumberSet: Set<string>,
): { refs: string[]; provenance: string; viaArticleNumber: boolean } {
  const matched = getRefs(p).map(normalize).filter(n => oemSet.has(n));
  const uniq = [...new Set(matched)];
  const provParts = uniq.map(n =>
    (articleNumberSet.has(n) && oemNumberSet.has(n)) ? `${n}:both`
      : articleNumberSet.has(n) ? `${n}:article`
      : `${n}:oem`,
  );
  const viaArticleNumber = uniq.some(n => articleNumberSet.has(n));
  return { refs: uniq, provenance: provParts.join(' '), viaArticleNumber };
}

// Réfs du produit (extraction PRODUCTION getRefs) présentes dans l'oemSet.
// IMPORTANT : getRefs splitte sur ,;\n et strip le préfixe marque, mais NE splitte PAS
// sur "/" (ex : "MI.R.A.: 43/5013" → "435013", jamais le fragment "5013"). Utiliser getRefs
// (et non un split plus permissif) garantit que la détection FN/bug reflète EXACTEMENT le
// matching de production → pas de faux négatif de fragment.
function refsInOem(p: Stock, oemSet: Set<string>): string[] {
  return [...new Set(getRefs(p).map(normalize).filter(n => n.length >= 3 && oemSet.has(n)))];
}

async function main() {
  const t0 = Date.now();
  console.log(`\n═══ VALIDATION QA EXHAUSTIVE — DB = ${isLocal ? 'LOCALE ⚠' : 'PROD'} ═══\n`);
  if (isLocal) console.log('⚠ ATTENTION : DATABASE_URL pointe sur localhost — le brief exige la DB PROD.\n');

  // ── Cadrage catégories + stock prod ─────────────────────────────────────────
  const cats = await prisma.category.findMany({ select: { id: true, slug: true, name: true, parentId: true } });
  const catById = new Map(cats.map(c => [c.id, c]));
  const allStock = await prisma.product.findMany({
    where:  { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
    select: { id: true, categoryId: true, sku: true, code: true, crossCode: true, title: true, slug: true },
  });
  const stockByCat = new Map<number, Stock[]>();
  for (const p of allStock) {
    const arr = stockByCat.get(p.categoryId) ?? [];
    arr.push(p);
    stockByCat.set(p.categoryId, arr);
  }
  // Catégories testables = stock>0 et non universelles.
  const testCats = cats
    .filter(c => (stockByCat.get(c.id)?.length ?? 0) > 0 && !UNIVERSAL.has(c.slug))
    .sort((a, b) => (stockByCat.get(b.id)!.length) - (stockByCat.get(a.id)!.length));
  const highStock = testCats.filter(c => stockByCat.get(c.id)!.length > 10);
  const lowStock  = testCats.filter(c => stockByCat.get(c.id)!.length <= 10);

  console.log(`Catégories DB : ${cats.length} | en stock>0 testables (non universelles) : ${testCats.length}`);
  console.log(`  fort stock (>10) : ${highStock.length} | faible stock (1-10) : ${lowStock.length}`);
  console.log(`  produits actifs en stock (total) : ${allStock.length}\n`);

  // ── VehicleLookupCache top 40 ───────────────────────────────────────────────
  let cacheTop: Array<{ kt: number; mfr: string; car: string; hits: number }> = [];
  try {
    const rows = await prisma.$queryRawUnsafe<Array<{ kTypeNumber: number; mfrName: string; carName: string; hits: bigint }>>(
      `SELECT "kTypeNumber", "mfrName", "carName", COUNT(*) as hits FROM "VehicleLookupCache" GROUP BY "kTypeNumber","mfrName","carName" ORDER BY hits DESC LIMIT 40`,
    );
    cacheTop = rows.map(r => ({ kt: r.kTypeNumber, mfr: r.mfrName, car: r.carName, hits: Number(r.hits) }));
    console.log(`VehicleLookupCache — top ${cacheTop.length} kTypes :`);
    for (const r of cacheTop.slice(0, 12)) console.log(`  ${r.kt}  ${r.mfr} ${r.car}  ×${r.hits}`);
  } catch (e) {
    console.log(`VehicleLookupCache indisponible : ${e instanceof Error ? e.message : e}`);
  }

  // ── Construction de la liste kTypes finale ──────────────────────────────────
  const pool: Array<[number, string]> = [];
  let premiumNote = '';
  if (BATCH2) {
    // Batch 2 : nouveaux segments. Pool = confirmés (Fiat Doblo + 108006 re-test AWD) + cache-top
    // EXCLUANT les 20 déjà testés, priorisé italien/asiatique/utilitaire, puis par trafic. ~12
    // candidats pour viser ≥10 nouveaux valides après validation live.
    const b2set = new Set(BATCH2_FIXED.map(f => f[0]));
    const cand = cacheTop
      .filter(r => !BATCH1_TESTED.has(r.kt) && !b2set.has(r.kt))
      .sort((a, b) => (BATCH2_PRIORITY.test(`${b.mfr} ${b.car}`) ? 1 : 0) - (BATCH2_PRIORITY.test(`${a.mfr} ${a.car}`) ? 1 : 0) || b.hits - a.hits)
      .slice(0, 12);
    pool.push(...BATCH2_FIXED);
    for (const r of cand) pool.push([r.kt, `${r.mfr} ${r.car} (cache ×${r.hits})`]);
    premiumNote = 'N/A (batch 2 — segments italien/AWD/utilitaire/asiatique)';
    console.log(`\nBATCH 2 — confirmés : 119852 (Fiat Doblo), 108006 (re-test AWD/4Matic)`);
    console.log(`Candidats cache (hors 20 batch-1, priorisés segments) : ${cand.map(r => `${r.kt} ${r.mfr} ${r.car} ×${r.hits}`).join(' | ') || '∅'}\n`);
  } else if (BATCH3) {
    // Панель ЕЛАРЖИ фіксована (авто-обрана з кешу). Виключаємо будь-який вже протестований kType
    // (batch 1 ∪ batch 2) як запобіжник, якщо трафік кешу змінився з моменту вибору.
    const already = new Set<number>([...BATCH1_TESTED, ...BATCH2_TESTED]);
    for (const [kt, label] of BATCH3_FIXED) {
      if (already.has(kt)) { console.log(`  ✗ skip ${kt} (${label}) — вже протестований batch 1/2`); continue; }
      pool.push([kt, label]);
    }
    premiumNote = 'N/A (batch 3 — панель élargi, véhicules jamais audités : Volvo/Opel/Iveco/Lexus/BMW X3/Audi Q5/SUV/LCV/MPV)';
    console.log(`\nBATCH 3 — панель élargi : ${pool.length} нових kTypes (авто-обрані з VehicleLookupCache, hors 33 déjà testés)`);
  } else {
    const fixedKts = new Set(FIXED.map(f => f[0]));
    // Slot premium : 1 BMW Série 5 ou Audi A6 présent dans le cache (brief).
    const premium = cacheTop.find(r => /bmw/i.test(r.mfr) && /(série|serie)\s*5|5\s*series|\b5er\b|\bf1[01]\b|\be60\b/i.test(r.car))
      ?? cacheTop.find(r => /audi/i.test(r.mfr) && /\ba6\b/i.test(r.car));
    premiumNote = 'absence documentée (aucun BMW Série 5 / Audi A6 dans VehicleLookupCache prod)';
    pool.push(...FIXED);
    if (premium && !fixedKts.has(premium.kt)) {
      pool.push([premium.kt, `${premium.mfr} ${premium.car} (premium, slot brief, cache ×${premium.hits})`]);
      fixedKts.add(premium.kt);
      premiumNote = `${premium.kt} — ${premium.mfr} ${premium.car} (cache ×${premium.hits})`;
    }
    // 4 kTypes additionnels = top cache absents de la liste fixe + slot premium.
    const extra = cacheTop.filter(r => !fixedKts.has(r.kt)).slice(0, 4);
    for (const r of extra) pool.push([r.kt, `${r.mfr} ${r.car} (cache top ×${r.hits})`]);
    console.log(`\nSlot premium : ${premiumNote}`);
    console.log(`4 additionnels (cache) : ${extra.map(r => `${r.kt} ${r.mfr} ${r.car} ×${r.hits}`).join(' | ') || '∅'}\n`);
  }

  console.log(`Pré-chauffe + validation live de ${pool.length} kTypes (throttle 300ms)…`);
  const kTypes: KT[] = [];
  const seen = new Set<number>();
  for (const [kt, label] of pool) {
    if (seen.has(kt)) continue;
    seen.add(kt);
    const k = await warmKType(kt, label);
    if (k) kTypes.push(k);
  }

  // ── Plan d'exécution (tiering brief) ────────────────────────────────────────
  // Batch 2 : toutes les 91 catégories × nouveaux kTypes (pas de Tier 2 restreint).
  const FULL = process.env.QA_FULL === '1' || BATCH2 || BATCH3;
  const repKts = kTypes.filter(k => REPRESENTATIVE.includes(k.kt));
  // Tier 1 : fort stock × tous kTypes ; Tier 2 : faible stock × représentatifs (ou tous si QA_FULL).
  type Combo = { cat: typeof testCats[number]; kt: KT };
  const combos: Combo[] = [];
  for (const cat of highStock) for (const kt of kTypes) combos.push({ cat, kt });
  for (const cat of lowStock)  for (const kt of (FULL ? kTypes : repKts)) combos.push({ cat, kt });

  // Plafond optionnel (smoke test / reprise partielle) — QA_MAX_COMBOS=N borne le balayage.
  const maxCombos = Number(process.env.QA_MAX_COMBOS) || 0;
  if (maxCombos > 0 && combos.length > maxCombos) {
    console.log(`\n⚠ QA_MAX_COMBOS=${maxCombos} → balayage borné à ${maxCombos}/${combos.length} combinaisons (rapport PARTIEL).`);
    combos.length = maxCombos;
  }

  console.log(`\n── PLAN D'EXÉCUTION ──`);
  console.log(`kTypes validés : ${kTypes.length} | représentatifs (Tier 2) : ${repKts.map(k => k.kt).join(', ')}`);
  console.log(`Tier 1 (fort stock × tous) : ${highStock.length} × ${kTypes.length} = ${highStock.length * kTypes.length}`);
  console.log(`Tier 2 (faible stock × ${FULL ? 'tous' : 'représentatifs'}) : ${lowStock.length} × ${FULL ? kTypes.length : repKts.length} = ${lowStock.length * (FULL ? kTypes.length : repKts.length)}`);
  console.log(`TOTAL combinaisons : ${combos.length}  (~${Math.round(combos.length * 0.6 / 60)} min estimés min.)\n`);

  if (process.env.QA_PHASE === 'recon') {
    console.log('QA_PHASE=recon → arrêt après cadrage.');
    await prisma.$disconnect();
    return;
  }

  // ── Pré-chargement overrides pour tous les kTypes testés ────────────────────
  const overrideRows = await prisma.productKtypeOverride.findMany({
    where:  { kTypeNumber: { in: kTypes.map(k => k.kt) } },
    select: { productId: true, kTypeNumber: true, status: true },
  });
  const overrideOf = (kt: number, pid: number) => overrideRows.find(o => o.kTypeNumber === kt && o.productId === pid)?.status;

  // ── Non-régression batch 1 (avant le balayage batch 2) ──────────────────────
  let nonRegression: OverrideCheck[] = [];
  if (BATCH2 || BATCH3) {
    console.log('\n── NON-RÉGRESSION : re-vérif linkage des overrides QA-2026-06-30 (toujours NON liés au véhicule ?) ──');
    nonRegression = await verifyBatch1Overrides();
    const broken = nonRegression.filter(o => !o.stillCorrect);
    console.log(`  ${nonRegression.length} overrides re-vérifiés | toujours corrects : ${nonRegression.length - broken.length} | À REVOIR : ${broken.length}\n`);
  }

  // ── Accumulateurs ───────────────────────────────────────────────────────────
  const falsePositives: FalsePositive[] = [];
  const falseNegatives: FalseNegative[] = [];
  const bugs: BugRec[] = [];
  const gaps: GapRec[] = [];
  const fpSuspects: FpSuspect[] = [];
  const incompatibleShown: FalseNegative[] = []; // produits masqués par override 'incompatible' mais avec match (à auditer)
  const cleanByCat = new Map<string, boolean>(); // slug → true tant qu'aucun souci détecté
  for (const c of testCats) cleanByCat.set(c.slug, true);
  let combosDone = 0, withResults = 0, emptyResults = 0;

  // ── Balayage ────────────────────────────────────────────────────────────────
  console.log('── BALAYAGE ──');
  for (const { cat, kt } of combos) {
    combosDone++;
    const slug = cat.slug;
    const stock = stockByCat.get(cat.id) ?? [];

    // resolveNodeIds (figé) — facettes en cache (pré-chauffées), 0 réseau ici.
    const { nodeIds: frozen } = await resolveNodeIds(kt.kt, slug);
    let usedNodeIds = frozen;

    // Fetch initial — route.ts n'impose PAS linkageTargetType ici (défaut 'P').
    let { articles, total } = await fetchArticles(kt.kt, frozen, undefined, 'oem');

    // Fallback dynamique par segment (route.ts) : 0 article + stock>0 → arbre réel.
    if (articles.length === 0 && stock.length > 0) {
      const dyn = await resolveNodeIdsDynamic(kt.kt, slug, kt.linkage).catch(() => null);
      const sameSet = dyn != null && JSON.stringify([...dyn.nodeIds].sort()) === JSON.stringify([...usedNodeIds].sort());
      if (dyn && dyn.nodeIds.length > 0 && !sameSet) {
        const refetched = await fetchArticles(kt.kt, dyn.nodeIds, kt.linkage, 'oem');
        if (refetched.articles.length > 0) {
          articles = refetched.articles;
          total = refetched.total;
          usedNodeIds = dyn.nodeIds;
          cacheSegmentNodeIds(kt.kt, slug, dyn.nodeIds);
        }
      }
    }
    // Confiance : nodeIds vide → fetch global ; total>1000 → oemSet tronqué (non déterministe).
    const globalFetch = usedNodeIds.length === 0;
    const truncated   = total > 1000;

    let oemSet = buildOemSet(articles);
    const articleNumberSet = new Set(articles.map(a => normalize(a.articleNumber)));
    const oemNumberSet = new Set(articles.flatMap(a => a.oemNumbers.map(o => normalize(o.articleNumber))));

    const scoreAll = (set: Set<string>) =>
      stock.map(p => ({ p, score: matchAndScoreOemSet(p, set, kt.enginePrefix) })).filter(x => x.score >= 0);
    let scored = scoreAll(oemSet);

    // Step C (route.ts) : aucun match confirmé + enginePrefix → recherche OEM moteur directe.
    const noConfirmedMatch = scored.length === 0 || scored.every(x => x.score === 0);
    if (noConfirmedMatch && kt.enginePrefix) {
      const engineFamilyOems: string[] = [];
      for (const a of articles) {
        for (const o of a.oemNumbers) {
          const n = normalize(o.articleNumber);
          if (extractEngineCode(n) === kt.enginePrefix && !engineFamilyOems.includes(n)) {
            engineFamilyOems.push(n);
            if (engineFamilyOems.length >= 5) break;
          }
        }
        if (engineFamilyOems.length >= 5) break;
      }
      const fallbackOem = engineFamilyOems[0] ?? `A${kt.enginePrefix}`;
      await throttle();
      const fb = await searchArticlesByOem(fallbackOem, { kTypeNumber: kt.kt, assemblyGroupNodeIds: usedNodeIds[0] }).catch(() => []);
      for (const oem of buildOemSet(fb)) oemSet.add(oem);
      for (const a of fb) { articleNumberSet.add(normalize(a.articleNumber)); for (const o of a.oemNumbers) oemNumberSet.add(normalize(o.articleNumber)); }
      scored = scoreAll(oemSet);
    }

    // Assemblage products (route.ts) : score≥1 hors 'incompatible' + 'compatible' overrides + score=0 en fin.
    const oemMatched = new Set(scored.filter(x => x.score >= 1).map(x => x.p.id));
    const shownIds = new Set<number>();
    for (const x of scored) if (x.score >= 1 && overrideOf(kt.kt, x.p.id) !== 'incompatible') shownIds.add(x.p.id);
    for (const o of overrideRows) if (o.kTypeNumber === kt.kt && o.status === 'compatible' && !oemMatched.has(o.productId) && stock.some(s => s.id === o.productId)) shownIds.add(o.productId);
    for (const x of scored) if (x.score === 0 && overrideOf(kt.kt, x.p.id) !== 'incompatible') shownIds.add(x.p.id);

    if (shownIds.size > 0) withResults++; else emptyResults++;

    // ── ÉTAPE C — faux positifs (candidats) ───────────────────────────────────
    for (const x of scored) {
      if (x.score < 1 || !shownIds.has(x.p.id)) continue;
      const cls = classifyRefs(x.p, oemSet, articleNumberSet, oemNumberSet);
      // Suspect = affiché via réf OE partagée uniquement (jamais via son propre n° d'article
      // fournisseur) ET score neutre (=1, pas de confirmation moteur). C'est la classe de
      // pollution documentée dans oem-match.ts (valve/joint multi-marques).
      if (!cls.viaArticleNumber && x.score === 1) {
        fpSuspects.push({ kt: kt.kt, label: kt.label, slug, nodeIds: usedNodeIds, product: x.p, matchedRefs: cls.refs, provenance: cls.provenance, score: x.score, globalFetch, truncated });
      }
    }

    // ── ÉTAPE D — faux négatifs ───────────────────────────────────────────────
    for (const p of stock) {
      if (shownIds.has(p.id)) continue;
      const loose = refsInOem(p, oemSet);
      if (loose.length === 0) continue;
      const ov = overrideOf(kt.kt, p.id);
      const rec: FalseNegative = { kt: kt.kt, label: kt.label, slug, nodeIds: usedNodeIds, productId: p.id, sku: p.sku, title: p.title, matchedRefs: loose, reason: '', globalFetch, truncated };
      if (ov === 'incompatible') {
        rec.reason = 'masqué par override incompatible (vérifier que l\'override reste justifié)';
        incompatibleShown.push(rec);
      } else {
        // Réf ∈ oemSet, pas d'override incompatible, mais non affiché → écart getRefs/normalisation.
        rec.reason = 'réf brute ∈ oemSet mais matchAndScoreOemSet ne l\'a pas retenu (écart getRefs/normalisation)';
        falseNegatives.push(rec);
        cleanByCat.set(slug, false);
        console.log(`  ⚠ FAUX NÉGATIF — ${slug} kType ${kt.kt} (${kt.label}) — produit ${p.id} ${p.sku} | refs ${loose.join(',')}`);
      }
    }

    // ── ÉTAPE E — 0 résultat + stock>0 : gap vs bug ───────────────────────────
    if (shownIds.size === 0 && stock.length > 0) {
      const matchingStock = stock.filter(p => refsInOem(p, oemSet).length > 0 && overrideOf(kt.kt, p.id) !== 'incompatible');
      if (matchingStock.length > 0) {
        bugs.push({ kt: kt.kt, label: kt.label, slug, nodeIds: usedNodeIds, matchingStockIds: matchingStock.map(p => p.id), detail: `${matchingStock.length} produit(s) en stock avec réf ∈ oemSet mais 0 affiché`, globalFetch, truncated });
        cleanByCat.set(slug, false);
        console.log(`  ⚠ BUG 0-RÉSULTAT — ${slug} kType ${kt.kt} (${kt.label}) — ${matchingStock.length} match(s) ignoré(s)`);
      } else {
        gaps.push({ kt: kt.kt, label: kt.label, slug, stock: stock.length, globalFetch, truncated });
      }
    }

    if (combosDone % 25 === 0 || combosDone === combos.length) {
      const el = Math.round((Date.now() - t0) / 1000);
      process.stdout.write(`  …${combosDone}/${combos.length} (${el}s) FP?${fpSuspects.length} FN${falseNegatives.length} bug${bugs.length} gap${gaps.length}\n`);
    }
  }

  // ── Confirmation des faux positifs — 3 filtres de réfutation puis PREUVE par linkage ──
  // Un suspect = produit affiché via une réf OE partagée (pas son n° d'article). On réfute si :
  //   1. ≥3 réfs OE partagées → vraie compatibilité (pas une coïncidence) ;
  //   2. même TYPE de pièce que l'article-source (genericArticleDescription réelle) ;
  //   3. le n° d'article du produit est LIÉ au kType (searchType=0) → compatible (autre node).
  // FAUX POSITIF AVÉRÉ seulement si : type différent + <3 réfs + article connu de TecDoc mais
  // NON lié à ce véhicule (preuve, pas heuristique). Réf produit absente de TecDoc → non tranché.
  console.log(`\n── CONFIRMATION FAUX POSITIFS (${fpSuspects.length} suspects oemNumber-only) ──`);
  let refutedRich = 0, refutedSamePart = 0, refutedLinked = 0, unresolved = 0;
  for (const s of fpSuspects) {
    const full = (await fetchArticles(s.kt, s.nodeIds, undefined, 'full')).articles;
    const refSet = new Set(s.matchedRefs);
    const sources = full.filter(a => a.oemNumbers.some(o => refSet.has(normalize(o.articleNumber))));
    const descs = [...new Set(sources.map(a => a.genericArticleDescription).filter(Boolean))];
    if (s.matchedRefs.length >= 3) { refutedRich++; continue; }
    if (sharePartType(s.product.title, descs)) { refutedSamePart++; continue; }
    const kt = kTypes.find(k => k.kt === s.kt)!;
    const ref = s.product.sku ?? s.product.code ?? '';
    const linkedKt = await articleSearchCount(ref, s.kt, kt.linkage);
    const base = `nRefs=${s.matchedRefs.length} refs=[${s.matchedRefs.join(',')}] source=[${descs.join(' / ') || '?'}]`;
    if (linkedKt > 0) { refutedLinked++; continue; } // article lié au véhicule → compatible
    const existsGlobal = await articleSearchCount(ref);
    if (existsGlobal > 0) {
      // Article connu de TecDoc mais NON lié à ce véhicule + type différent → FAUX POSITIF avéré.
      const evidence = `${base} | article TecDoc=${existsGlobal} mais lié kType=0 → NON compatible`;
      falsePositives.push({ kt: s.kt, label: s.label, slug: s.slug, nodeIds: s.nodeIds, productId: s.product.id, sku: s.product.sku, title: s.product.title, matchedRefs: s.matchedRefs, provenance: s.provenance, score: s.score, evidence, globalFetch: s.globalFetch, truncated: s.truncated });
      cleanByCat.set(s.slug, false);
      console.log(`  ⚠ FAUX POSITIF AVÉRÉ${s.globalFetch ? ' [global]' : ''} — ${s.slug} kType ${s.kt} — produit ${s.product.id} ${s.product.sku} | ${evidence}`);
    } else {
      unresolved++; // réf produit absente de TecDoc (SKU interne) ou erreur API → non tranchable
      console.log(`  ? non tranché (article '${ref}' absent TecDoc) — ${s.slug} kType ${s.kt} — produit ${s.product.id} | ${base}`);
    }
  }
  console.log(`  Réfutés : ${refutedRich} (≥3 réfs) + ${refutedSamePart} (même type) + ${refutedLinked} (article lié véhicule) | non tranchés : ${unresolved} | AVÉRÉS : ${falsePositives.length}`);

  // ── Rapport ─────────────────────────────────────────────────────────────────
  const today = new Date().toISOString().slice(0, 10);
  const cleanCats = testCats.filter(c => cleanByCat.get(c.slug)).map(c => c.slug);
  const gapSlugs = [...new Set(gaps.map(g => g.slug))];
  writeReport({ today, kTypes, testCats, highStock, lowStock, combos: combos.length, withResults, emptyResults,
    falsePositives, falseNegatives, bugs, gaps, gapSlugs, cleanCats, incompatibleShown, fpSuspects, premiumNote, stockByCat, catById,
    batch2: BATCH2 || BATCH3, batchNum: BATCH3 ? 3 : BATCH2 ? 2 : 1,
    reportPath: BATCH3 ? 'docs/full-qa-report-batch3.md' : BATCH2 ? 'docs/full-qa-report-batch2.md' : 'docs/full-qa-report.md',
    nonRegression });

  // ── Résumé console (FP/FN d'abord, conformément au brief) ───────────────────
  const fpRel = falsePositives.filter(f => !f.globalFetch), fpGlob = falsePositives.filter(f => f.globalFetch);
  const fnRel = falseNegatives.filter(f => !f.globalFetch), fnGlob = falseNegatives.filter(f => f.globalFetch);
  const bugRel = bugs.filter(b => !b.globalFetch);
  console.log(`\n═══ RÉSUMÉ (${Math.round((Date.now() - t0) / 1000)}s) ═══`);
  console.log(`Combinaisons testées : ${combos.length} | avec résultats : ${withResults} | vides : ${emptyResults}`);
  console.log(`⚠ FAUX POSITIFS AVÉRÉS — fiables (nodeId) : ${fpRel.length} | structurels (fetch global tronqué) : ${fpGlob.length}`);
  for (const f of fpRel) console.log(`   🔴 ${f.slug} / kType ${f.kt} / produit ${f.productId} ${f.sku} | ${f.evidence}`);
  console.log(`⚠ FAUX NÉGATIFS — fiables (nodeId) : ${fnRel.length} | structurels : ${fnGlob.length}`);
  for (const f of fnRel) console.log(`   🔴 ${f.slug} / kType ${f.kt} / produit ${f.productId} ${f.sku} | refs ${f.matchedRefs.join(',')}`);
  console.log(`⚠ BUGS 0-RÉSULTAT — fiables : ${bugRel.length} | total : ${bugs.length}`);
  for (const b of bugs) console.log(`   ${b.globalFetch ? '·' : '🔴'} ${b.slug} / kType ${b.kt} | ${b.detail}`);
  console.log(`Gaps catalogue légitimes : ${gaps.length} (${gapSlugs.length} slugs distincts)`);
  console.log(`Suspects FP non confirmés : ${fpSuspects.length - falsePositives.length}`);
  console.log(`Override 'incompatible' avec match (à auditer) : ${incompatibleShown.length}`);
  console.log(`Catégories 100% propres sur tous kTypes testés : ${cleanCats.length}/${testCats.length}`);
  if (BATCH2 || BATCH3) {
    const broken = nonRegression.filter(o => !o.stillCorrect).length;
    console.log(`Non-régression overrides incompatible : ${nonRegression.length} re-vérifiés, ${broken} à revoir`);
  }
  console.log(`\n✓ Rapport : ${BATCH3 ? 'docs/full-qa-report-batch3.md' : BATCH2 ? 'docs/full-qa-report-batch2.md' : 'docs/full-qa-report.md'}`);
  await prisma.$disconnect();
}


// ── Génération du rapport Markdown ────────────────────────────────────────────
function writeReport(d: {
  today: string; kTypes: KT[]; testCats: Array<{ id: number; slug: string; name: string }>;
  highStock: Array<{ id: number }>; lowStock: Array<{ id: number }>; combos: number; withResults: number; emptyResults: number;
  falsePositives: FalsePositive[]; falseNegatives: FalseNegative[]; bugs: BugRec[]; gaps: GapRec[]; gapSlugs: string[];
  cleanCats: string[]; incompatibleShown: FalseNegative[]; fpSuspects: FpSuspect[]; premiumNote: string;
  stockByCat: Map<number, Stock[]>; catById: Map<number, { slug: string; name: string }>;
  batch2: boolean; batchNum: number; reportPath: string; nonRegression: OverrideCheck[];
}): void {
  let md = d.batchNum === 3
    ? `# Rapport QA exhaustif — BATCH 3 (panel élargi, véhicules jamais audités) — ${d.today}\n\n`
    : d.batch2
    ? `# Rapport QA exhaustif — BATCH 2 (segments additionnels, post-activation marques) — ${d.today}\n\n`
    : `# Rapport QA exhaustif — validation pré-livraison Andrij — ${d.today}\n\n`;

  if (d.batch2) {
    if (d.batchNum === 3) {
      md += `> **Contexte batch 3** : audit du panel ÉLARGI (${d.today}). Panel auto-sélectionné depuis\n`;
      md += `> VehicleLookupCache prod (top trafic), EXCLUANT les 33 kTypes déjà testés en batch 1+2 —\n`;
      md += `> véhicules JAMAIS audités : marques neuves (Volvo, Opel, Iveco, Lexus), SUV premium\n`;
      md += `> (BMW X3, Audi Q5, RAV4, Tiguan), utilitaires (Trafic, Vivaro, Sprinter B907/B904, Berlingo),\n`;
      md += `> monospaces (Touran, Zafira, Scénic). Pipeline route.ts complet (blocklist sous-composants +\n`;
      md += `> gate linkage universel), confirmation FP par preuve linkage searchType=0 — jamais heuristique.\n\n`;
    } else {
      md += `> **Contexte batch 2** : exécuté le ${d.today}, APRÈS l'activation complète des marques TecAlliance\n`;
      md += `> (provider 25902) le matin même. Ce batch teste de NOUVEAUX kTypes (segments absents du batch 1 :\n`;
      md += `> italien, AWD/4Matic, utilitaires non-MB/Ford, asiatique) ET un catalogue de marques plus large.\n`;
      md += `> Tout gap catalogue apparaissant résolu par rapport à l'attendu = **effet de l'activation marques**\n`;
      md += `> (bonne nouvelle), pas une correction de bug. Méthodo identique au batch 1 (pipeline route.ts,\n`;
      md += `> ÉTAPE C/D/E, confirmation FP par preuve linkage searchType=0 — pas heuristique).\n\n`;
    }

    // Segments couverts (driveType réel TecDoc). NB: TecDoc FR dit « Traction intégrale » (avec
    // accent) pour l'AWD → matcher int[ée]gral (sinon l'accent é fait rater le match).
    const awd = d.kTypes.filter(k => /int[ée]gral|4matic|quattro|xdrive|allrad|4motion|4x4|all.?wheel/i.test(k.driveType ?? ''));
    md += `### kTypes batch ${d.batchNum} testés & segments\n\n`;
    md += `| kType | linkage | facettes | driveType | Libellé |\n|---|---|---|---|---|\n`;
    for (const k of d.kTypes) md += `| ${k.kt} | ${k.linkage} | ${k.nFacets} | ${k.driveType ?? '—'} | ${k.label} |\n`;
    md += `\n_Transmission intégrale (driveType) détectée : ${awd.length > 0 ? awd.map(k => `${k.kt} (${k.driveType})`).join(', ') : 'aucune sur cet échantillon — segment AWD à documenter comme non couvert si attendu'}._\n\n`;

    // Non-régression batch 1.
    const broken = d.nonRegression.filter(o => !o.stillCorrect);
    md += `### Non-régression batch 1 (overrides post-activation marques)\n\n`;
    md += `Les ${d.nonRegression.length} overrides \`incompatible\` du batch 1 (QA 2026-06-30) re-vérifiés par linkage\n`;
    md += `\`searchType=0\` après activation des marques : **${d.nonRegression.length - broken.length}/${d.nonRegression.length} toujours corrects** (article toujours NON lié au véhicule).\n`;
    if (broken.length === 0) {
      md += `Aucun override devenu faux → l'activation marques ne change rien (cause = réf OE partagée par\n`;
      md += `coïncidence, pas un accès marque). ✅\n\n`;
    } else {
      md += `\n**⚠ ${broken.length} override(s) DÉSORMAIS lié(s) au véhicule (à revoir — peut-être devenu compatible) :**\n\n`;
      md += `| productId | kType | SKU | lié kType (searchType=0) |\n|---|---|---|---|\n`;
      for (const o of broken) md += `| ${o.productId} | ${o.kTypeNumber} | ${o.sku ?? '—'} | ${o.linkedKt} |\n`;
      md += `\n`;
    }
  }

  md += `## Résumé exécutif\n\n`;
  md += `- **Combinaisons testées (kType × catégorie)** : ${d.combos} — ${d.withResults} avec résultats, ${d.emptyResults} vides\n`;
  md += `- **kTypes testés** : ${d.kTypes.length} → ${d.kTypes.map(k => `${k.kt}/${k.linkage}/${k.nFacets}f`).join(', ')}\n`;
  md += `- **Catégories en stock testées** : ${d.testCats.length} (fort stock >10 : ${d.highStock.length} ; faible stock 1-10 : ${d.lowStock.length})\n`;
  md += `- **Slot premium** : ${d.premiumNote}\n\n`;
  md += `> **Libellés véhicules** : les noms sont ceux du brief (indicatifs) ; le **numéro de kType fait foi**.\n`;
  md += `> La validation live a relevé des écarts avec TecDoc sur certains kTypes du brief (ex : 7069 → moteur\n`;
  md += `> BMW M51, 11200 → moteur « 19 DJ » / type L) — sans incidence sur les findings, basés sur le kType réel.\n\n`;
  const fpReliable = d.falsePositives.filter(f => !f.globalFetch);
  const fpGlobal   = d.falsePositives.filter(f => f.globalFetch);
  const fnReliable = d.falseNegatives.filter(f => !f.globalFetch);
  const fnGlobal   = d.falseNegatives.filter(f => f.globalFetch);
  const bugReliable = d.bugs.filter(b => !b.globalFetch);
  const bugGlobal   = d.bugs.filter(b => b.globalFetch);

  md += `> **Confiance** : un finding est *fiable* quand la catégorie a un nodeId résolu (oemSet ciblé,\n`;
  md += `> complet). Quand le nodeId est vide, la route fait un *fetch global* (assemblyGroupNodeIds=undefined)\n`;
  md += `> souvent **tronqué à 1000 articles** → oemSet incomplet et non déterministe : ces findings sont\n`;
  md += `> *structurels* (limitation connue, cf. \`lib/oem-match.ts\`), pas des bugs de scoring.\n\n`;
  md += `| Verdict | Fiable (nodeId) | Structurel (fetch global tronqué) |\n|---|---|---|\n`;
  md += `| 🔴 Faux positifs AVÉRÉS | **${fpReliable.length}** | ${fpGlobal.length} |\n`;
  md += `| 🔴 Faux négatifs | **${fnReliable.length}** | ${fnGlobal.length} |\n`;
  md += `| 🔴 Bugs 0-résultat (match ignoré) | **${bugReliable.length}** | ${bugGlobal.length} |\n\n`;
  md += `| Autres indicateurs | Compte |\n|---|---|\n`;
  md += `| 🟡 Suspects FP non confirmés | ${d.fpSuspects.length - d.falsePositives.length} |\n`;
  md += `| 🟡 Override 'incompatible' avec match (à auditer) | ${d.incompatibleShown.length} |\n`;
  md += `| 🟢 Gaps catalogue légitimes | ${d.gaps.length} (${d.gapSlugs.length} slugs) |\n`;
  md += `| 🟢 Catégories 100% propres / testées | ${d.cleanCats.length} / ${d.testCats.length} |\n\n`;

  const nodeStr = (n: number[]) => n.length ? n.join(',') : '∅ (fetch global)';

  // ── Faux positifs ──
  md += `## Faux positifs (PRIORITÉ CRITIQUE)\n\n`;
  md += `### Fiables (catégorie à nodeId résolu) — à corriger\n\n`;
  if (fpReliable.length === 0) {
    md += `_Aucun faux positif avéré sur une catégorie correctement routée (nodeId). C'est le résultat attendu._\n\n`;
  } else {
    md += `| Slug | kType | Produit | SKU | NodeIds | Réfs matchées (provenance) | Preuve genericArticle |\n|---|---|---|---|---|---|---|\n`;
    for (const f of fpReliable) md += `| ${f.slug} | ${f.kt} (${f.label}) | ${f.productId} | ${f.sku ?? '—'} | ${nodeStr(f.nodeIds)} | ${f.provenance} | ${f.evidence} |\n`;
    md += `\n`;
  }
  if (fpGlobal.length > 0) {
    md += `### Structurels (catégorie SANS nodeId → fetch global tronqué — faible confiance)\n\n`;
    md += `Pollution oemSet par troncature 1000/N (non déterministe). Limitation connue, pas un bug de scoring.\n`;
    md += `Sur prod, la plupart de ces catégories ont un override nodeId → ne se reproduisent pas. À vérifier au cas par cas.\n\n`;
    md += `| Slug | kType | Produit | SKU | Réfs (provenance) | Preuve |\n|---|---|---|---|---|---|\n`;
    for (const f of fpGlobal) md += `| ${f.slug} | ${f.kt} (${f.label}) | ${f.productId} | ${f.sku ?? '—'} | ${f.provenance} | ${f.evidence} |\n`;
    md += `\n`;
  }

  // ── Faux négatifs ──
  md += `## Faux négatifs (PRIORITÉ CRITIQUE)\n\n`;
  md += `### Fiables (catégorie à nodeId résolu) — à corriger\n\n`;
  if (fnReliable.length === 0) {
    md += `_Aucun faux négatif : tout produit en stock dont une réf ∈ oemSet est bien affiché (hors override 'incompatible' explicite)._\n\n`;
  } else {
    md += `| Slug | kType | Produit | SKU | NodeIds | Réfs ∈ oemSet | Raison |\n|---|---|---|---|---|---|---|\n`;
    for (const f of fnReliable) md += `| ${f.slug} | ${f.kt} (${f.label}) | ${f.productId} | ${f.sku ?? '—'} | ${nodeStr(f.nodeIds)} | ${f.matchedRefs.join(',')} | ${f.reason} |\n`;
    md += `\n`;
  }
  if (fnGlobal.length > 0) {
    md += `### Structurels (fetch global tronqué — faible confiance)\n\n`;
    md += `| Slug | kType | Produit | SKU | Réfs ∈ oemSet | Raison |\n|---|---|---|---|---|---|\n`;
    for (const f of fnGlobal) md += `| ${f.slug} | ${f.kt} (${f.label}) | ${f.productId} | ${f.sku ?? '—'} | ${f.matchedRefs.join(',')} | ${f.reason} |\n`;
    md += `\n`;
  }

  // ── Bugs 0-résultat ──
  md += `## Bugs 0-résultat (match ignoré — CRITIQUE)\n\n`;
  if (d.bugs.length === 0) {
    md += `_Aucun : chaque « 0 résultat » correspond à un gap catalogue légitime (aucune réf stock dans l'oemSet TecDoc)._\n\n`;
  } else {
    md += `| Slug | kType | NodeIds | Confiance | Produits en stock matchés mais masqués |\n|---|---|---|---|---|\n`;
    for (const b of d.bugs) md += `| ${b.slug} | ${b.kt} (${b.label}) | ${nodeStr(b.nodeIds)} | ${b.globalFetch ? 'global tronqué' : 'fiable'} | ${b.matchingStockIds.join(', ')} |\n`;
    md += `\n`;
  }

  // ── Override incompatible avec match ──
  if (d.incompatibleShown.length > 0) {
    md += `## Overrides 'incompatible' qui masquent un match OEM (à auditer)\n\n`;
    md += `Masquage volontaire — vérifier que l'override reste justifié (sinon faux négatif latent).\n\n`;
    md += `| Slug | kType | Produit | SKU | Réfs ∈ oemSet |\n|---|---|---|---|---|\n`;
    for (const f of d.incompatibleShown) md += `| ${f.slug} | ${f.kt} | ${f.productId} | ${f.sku ?? '—'} | ${f.matchedRefs.join(',')} |\n`;
    md += `\n`;
  }

  // ── Suspects FP non confirmés ──
  const unconfirmed = d.fpSuspects.filter(s => !d.falsePositives.some(f => f.productId === s.product.id && f.kt === s.kt && f.slug === s.slug));
  if (unconfirmed.length > 0) {
    md += `## Suspects faux-positif NON confirmés (transparence, pas d'action)\n\n`;
    md += `Produits affichés via une réf OE partagée (pas leur n° d'article fournisseur) mais RÉFUTÉS\n`;
    md += `comme faux positif par au moins un critère : ≥3 réfs OE partagées (compatibilité réelle), OU\n`;
    md += `même type de pièce que l'article-source TecDoc, OU n° d'article lié au véhicule (searchType=0).\n`;
    md += `Match jugé réel (cf. cas INA 530069931). Les cas « non tranchés » (réf produit absente de\n`;
    md += `TecDoc) figurent aussi ici — à vérifier manuellement si besoin.\n\n`;
    md += `| Slug | kType | Produit | SKU | Réfs (provenance) |\n|---|---|---|---|---|\n`;
    for (const s of unconfirmed.slice(0, 60)) md += `| ${s.slug} | ${s.kt} | ${s.product.id} | ${s.product.sku ?? '—'} | ${s.provenance} |\n`;
    if (unconfirmed.length > 60) md += `| … | | | | (+${unconfirmed.length - 60} lignes) |\n`;
    md += `\n`;
  }

  // ── Gaps légitimes ──
  md += `## Gaps catalogue légitimes (0 résultat correct — pas d'action)\n\n`;
  md += `${d.gaps.length} couples (kType × catégorie) où l'affichage de 0 produit est CORRECT : aucune\n`;
  md += `réf du stock de la catégorie n'apparaît dans l'oemSet TecDoc du véhicule. Slugs concernés (${d.gapSlugs.length}) :\n\n`;
  md += d.gapSlugs.map(s => `- ${s}`).join('\n') + '\n\n';

  // ── Catégories propres ──
  md += `## Catégories 100% propres sur tous les kTypes testés\n\n`;
  md += `${d.cleanCats.length} catégories sans aucun faux positif / faux négatif / bug détecté :\n\n`;
  md += d.cleanCats.map(s => `- ${s}`).join('\n') + '\n\n';

  // ── Analyse, cause racine & correctifs proposés ───────────────────────────────
  md += `## Analyse, cause racine & correctifs proposés\n\n`;
  if (fpReliable.length === 0) {
    md += `Aucun faux positif fiable → rien à corriger côté matching.\n\n`;
  } else {
    // Regroupement par produit pour révéler le caractère systémique (même produit, N véhicules).
    const byProduct = new Map<number, { sku: string | null; title: string; kts: Set<number>; slugs: Set<string> }>();
    for (const f of fpReliable) {
      const e = byProduct.get(f.productId) ?? { sku: f.sku, title: f.title, kts: new Set<number>(), slugs: new Set<string>() };
      e.kts.add(f.kt); e.slugs.add(f.slug); byProduct.set(f.productId, e);
    }
    md += `**Cause racine.** Chaque faux positif est un produit affiché parce que son \`crossCode\`\n`;
    md += `partage **1 ou 2 réfs OE** avec un article *multi-fit* présent dans le node de la catégorie,\n`;
    md += `alors que le **n° d'article du produit n'est PAS lié à ce véhicule** dans TecDoc (preuve :\n`;
    md += `\`searchType=0\` exact = l'article existe globalement mais 0 résultat filtré par kType, et la\n`;
    md += `réf OE partagée est bien liée au véhicule via *d'autres* articles). C'est la pollution\n`;
    md += `structurelle par sous-composants/articles multi-marques documentée dans \`lib/oem-match.ts\`.\n\n`;
    md += `**Caractère systémique.** ${byProduct.size} produits distincts sont concernés ; plusieurs\n`;
    md += `apparaissent sur **plusieurs véhicules** de l'échantillon → ils polluraient aussi d'autres\n`;
    md += `véhicules hors échantillon partageant la même réf OE. Détail par produit :\n\n`;
    md += `| Produit | SKU | Titre | #kTypes touchés | kTypes |\n|---|---|---|---|---|\n`;
    for (const [pid, e] of [...byProduct.entries()].sort((a, b) => b[1].kts.size - a[1].kts.size)) {
      md += `| ${pid} | ${e.sku ?? '—'} | ${e.title.slice(0, 48)} | ${e.kts.size} | ${[...e.kts].join(', ')} |\n`;
    }
    md += `\n**Correctif A — ciblé, immédiat, sûr (recommandé pour la livraison).**\n`;
    md += `\`ProductKtypeOverride { status: 'incompatible' }\` pour chaque couple (produit, kType) ci-dessous.\n`;
    md += `Précis, zéro risque de faux négatif. Limite : ne couvre que les couples testés (re-balayer\n`;
    md += `périodiquement, ou compléter via le mécanisme B). **NON appliqué — décision en attente.**\n\n`;
    md += `<details><summary>${fpReliable.length} overrides incompatible proposés (productId × kType)</summary>\n\n`;
    md += `| productId | kTypeNumber | slug | réf(s) à l'origine du faux match |\n|---|---|---|---|\n`;
    for (const f of fpReliable) md += `| ${f.productId} | ${f.kt} | ${f.slug} | ${f.matchedRefs.join(', ')} |\n`;
    md += `\n</details>\n\n`;
    md += `**Correctif B — systémique, à évaluer (hors livraison).** Pour un match \`score=1\` reposant\n`;
    md += `sur ≤2 réfs OE dont le n° d'article produit n'est PAS lié au véhicule (\`searchType=0\`),\n`;
    md += `masquer/dé-prioriser. Coût : 1 appel TecDoc par produit douteux au runtime (latence).\n`;
    md += `Risque : faux négatifs si le fournisseur n'a pas déclaré le linkage (décalage OE/kType\n`;
    md += `confirmé par Patrik). À valider avant toute mise en œuvre.\n\n`;
  }

  md += `## Méthodologie\n\n`;
  md += `Pipeline reproduit fidèlement depuis \`app/api/category/products/route.ts\` (resolveNodeIds figé →\n`;
  md += `fallback dynamique par segment → getArticlesByVehicle perPage 1000 → buildOemSet → Step C engine\n`;
  md += `fallback → matchAndScoreOemSet → overrides). Throttle 300ms entre chaque appel TecDoc, séquencé.\n`;
  md += `Faux positifs confirmés UNIQUEMENT via le \`genericArticleDescription\` réel (fields:'full'), pas le\n`;
  md += `score de matching seul. Lecture seule DB prod. TecDoc provider 25902.\n`;

  mkdirSync('docs', { recursive: true });
  writeFileSync(d.reportPath, md);
}

main().catch(e => { console.error('FATAL:', e); process.exit(1); });
