/**
 * POST /api/search/results
 *
 * Уніфікований пошуковий бекенд — plate / VIN / ktype.
 * Тіло запиту: { type, q, page?, perPage?, assemblyGroupNodeId? }
 *
 * Флоу: kTypeNumber → TecDoc + Prisma (паралельно) → OEM cross-match → JSON
 */

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { resolvePlateWithMeta, resolveVin, VISError, type VISVehicle } from '@/lib/vis';
import {
  getArticlesByVehicle,
  getAssemblyGroupFacets,
  getVehicleDetails,
  searchArticlesByOem,
  TecDocError,
  DEFAULT_TECDOC_PARAMS,
  type TecDocArticle,
  type VehicleDetails,
} from '@/lib/tecdoc';
import { buildOemSet, extractEngineCode, matchAndScoreOemSet, normalize, getRefs } from '@/lib/oem-match';
import { MATCHING_V2, MATCHING_V4, BRAKE_VARIANT_FILTER, MATCHING_OE_GATE, classifyStockBinary, classifyStockV4 } from '@/lib/matching/apply';
import { brakeVariantFacet, isBrakeVariantSlug } from '@/lib/matching/brake-variant-facet';
import { oeGateHidden, isOeGateSlug } from '@/lib/matching/oe-gate';
import type { BrakeVariant } from '@/lib/matching/brake-variants';
import { getEngineIds } from '@/lib/matching/engine';
import { productIdentity, getLinkedLegacyIds, v4PathOf } from '@/lib/matching/v4';
import { isUniversalCategory, auditUniversalMismatch } from '@/lib/matching/universal';
import { resolveNodeIds } from '@/lib/category-match';
import { isSensitiveSlug } from '@/lib/matching/constructor-groups';
import { genericIdsForSlug } from '@/lib/matching/generic-ids';
import { Timing } from '@/lib/timing';

export const runtime = 'nodejs';

// Catégories universelles : SOURCE UNIQUE = lib/matching/universal.ts (union slug ∪ id ∪ chimie).
// La liste d'ids qui vivait ici divergeait de celle de /api/category/products (slugs) → un même produit
// pouvait être universel sur une page et filtré-véhicule sur l'autre. Cf. l'en-tête de universal.ts.

// ─── Типи ────────────────────────────────────────────────────────────────────

interface SearchRequest {
  type: 'plate' | 'vin' | 'ktype';
  q: string;
  page?: number;
  perPage?: number;
  assemblyGroupNodeId?: number;
}

export interface StockProduct {
  id: number;
  sku: string | null;
  title: string;
  price: number;
  slug: string;
  quantityStore: number;
  quantityStock: number;
  imageUrl?: string;
  categoryId: number;
  compatibilityUncertain?: boolean; // score=0 : OEM збігся, але інша родина двигуна
  // NB : `compatibility` (niveau 3-tiers) a été retiré — jamais peuplé par toStockProduct ni lu par le
  // front depuis le passage au commutateur BINAIRE (compatible / caché). Les niveaux « probable /
  // incertain » n'existent plus côté produit.
}

export interface UnifiedSearchResponse {
  ok: true;
  kTypeNumber: number;
  allVehicles: VISVehicle[];
  vehicle: {
    carName: string;
    mfrName: string;
    vin?: string;
    details: VehicleDetails | null;
  };
  assemblyGroups: Array<{
    assemblyGroupNodeId: number;
    assemblyGroupName: string;
    count: number;
  }>;
  totalFromTecDoc: number;
  catalogResults: Array<{
    dataSupplierId: number;   // clé React côté front
    articleNumber: string;
    mfrName: string;
    genericArticleDescription: string;
    imageUrl?: string;
  }>;
  stockResults: StockProduct[];
  visQuotaRemaining?: number;
  // Facet freinage (flag BRAKE_VARIANT_FILTER) : slug → variantes (essieu+Ø disque/taille). Filtrage client via productIds.
  brakeVariants?: Record<string, BrakeVariant[]>;
}

// ─── POST обробник ────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/search/results' });
  const T = new Timing();   // instrumentation perf (sprint P) — n'affecte jamais le corps de réponse
  const _visStart = performance.now();

  let body: SearchRequest;
  try {
    body = (await req.json()) as SearchRequest;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const { type, q, page = 1, perPage = 50, assemblyGroupNodeId } = body;

  if (!type || !['plate', 'vin', 'ktype'].includes(type)) {
    return NextResponse.json(
      { ok: false, error: 'type must be plate, vin, or ktype' },
      { status: 400 },
    );
  }
  if (!q || typeof q !== 'string' || q.trim().length === 0) {
    return NextResponse.json({ ok: false, error: 'q is required' }, { status: 400 });
  }

  log.info({ type, q: q.trim(), page, assemblyGroupNodeId }, 'Unified search start');

  // ── Крок 1: Визначення kTypeNumber ───────────────────────────────────────

  let kTypeNumber: number;
  let carName = '';
  let mfrName = '';
  let allVehicles: VISVehicle[]       = [];
  let visQuotaRemaining: number | undefined;

  try {
    if (type === 'ktype') {
      kTypeNumber = parseInt(q.trim(), 10);
      if (isNaN(kTypeNumber)) {
        return NextResponse.json({ ok: false, error: 'ktype must be a number' }, { status: 400 });
      }
      allVehicles = [{ kTypeNumber, carName, mfrName, firstCountry: 'FR' }];
    } else if (type === 'plate') {
      const CACHE_TTL_DAYS  = 30;
      const normalizedPlate = q.trim().replace(/[\s\-]/g, '').toUpperCase();

      // Перевіряємо кеш DB перед викликом VIS (економія квоти)
      const cached = await prisma.vehicleLookupCache.findUnique({ where: { plate: normalizedPlate } });
      if (cached && (Date.now() - cached.createdAt.getTime()) / 86_400_000 < CACHE_TTL_DAYS) {
        kTypeNumber = cached.kTypeNumber;
        carName     = cached.carName;
        mfrName     = cached.mfrName;
        allVehicles = [{ kTypeNumber, carName, mfrName, firstCountry: 'FR' }];
        log.info({ kTypeNumber, carName, source: 'cache' }, 'Vehicle resolved from cache');
        // Cache HIT = crédit VIS économisé → +1 consultation (non bloquant, pour /visquota)
        prisma.vehicleLookupCache.update({
          where: { plate: normalizedPlate }, data: { lookups: { increment: 1 } },
        }).catch(() => {});
      } else {
        const meta        = await resolvePlateWithMeta(normalizedPlate);
        allVehicles       = meta.vehicles;
        visQuotaRemaining = meta.visQuotaRemaining;
        if (allVehicles.length === 0) {
          return NextResponse.json(
            { ok: false, error: 'Véhicule non trouvé pour cette plaque' },
            { status: 404 },
          );
        }
        kTypeNumber = allVehicles[0].kTypeNumber;
        carName     = allVehicles[0].carName;
        mfrName     = allVehicles[0].mfrName;
        // Неблокуючий запис у кеш. create → lookups=1 (1-й реальний виклик VIS) ; update (після
        // TTL = новий виклик VIS) → +1 консультація.
        prisma.vehicleLookupCache.upsert({
          where:  { plate: normalizedPlate },
          update: { kTypeNumber, carName, mfrName, vin: null, createdAt: new Date(), lookups: { increment: 1 } },
          create: { plate: normalizedPlate, kTypeNumber, carName, mfrName, vin: null },
        }).catch(err => log.warn({ err }, 'VIS cache write failed'));
      }
    } else if (type === 'vin') {
      allVehicles = await resolveVin(q.trim());
      if (allVehicles.length === 0) {
        return NextResponse.json(
          { ok: false, error: 'Véhicule non trouvé pour ce VIN' },
          { status: 404 },
        );
      }
      kTypeNumber = allVehicles[0].kTypeNumber;
      carName     = allVehicles[0].carName;
      mfrName     = allVehicles[0].mfrName;
    } else {
      return NextResponse.json({ ok: false, error: 'type invalide' }, { status: 400 });
    }

    log.info({ kTypeNumber, carName, mfrName, vehicleCount: allVehicles.length }, 'Vehicle resolved');
    T.add('vis_resolve', performance.now() - _visStart);
  } catch (err) {
    if (err instanceof VISError) {
      const status = err.statusCode === 404 ? 404 : err.statusCode === 400 ? 400 : 502;
      log.warn({ error: err.message, type, q }, 'VIS resolution failed');
      return NextResponse.json({ ok: false, error: err.message }, { status });
    }
    log.error({ error: err, type, q }, 'Unexpected resolution error');
    return NextResponse.json(
      { ok: false, error: 'Erreur lors de la résolution du véhicule' },
      { status: 500 },
    );
  }

  // ── Крок 2: Паралельний запит TecDoc ─────────────────────────────────────

  let totalFromTecDoc = 0;
  let tecDocArticles: Awaited<ReturnType<typeof getArticlesByVehicle>>['articles'] = [];
  let assemblyGroups: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }> = [];
  let vehicleDetails: VehicleDetails | null = null;

  // Prisma запускається паралельно з TecDoc — між ними немає залежності
  // `crossCode` VOLONTAIREMENT ABSENT de ce SELECT — il pesait à lui seul ~14,4 Mo (≈53× le reste des
  // colonnes réunies : 2882 car. de moyenne × ~5300 lignes) transférés + désérialisés à CHAQUE requête.
  // Or 90,6% du stock passe par le canal v4_pair, dont la décision repose sur `legacyArticleId`
  // (identité pair-based) et ne lit JAMAIS crossCode — cf. lib/matching/v4-coverage.ts qui appelle déjà
  // v4PathOf avec `crossCode: null`. Seuls v3_fallback + chimie (~9,4%, ≈0,2 Mo) en ont besoin : ils sont
  // chargés à la demande par `loadCrossCodes` une fois les chemins connus. Verdict INCHANGÉ par construction.
  type StockedRow = {
    id: number; sku: string | null; title: string; price: unknown; slug: string;
    quantityStore: number; quantityStock: number;
    code: string | null; categoryId: number;
    images: { url: string }[];
  };
  const prismaPromise = prisma.product.findMany({
    where: {
      isActive: true,
      OR: [{ quantityStore: { gt: 0 } }, { quantityStock: { gt: 0 } }],
    },
    select: {
      id: true, sku: true, title: true, price: true, slug: true,
      quantityStore: true, quantityStock: true,
      code: true, categoryId: true,
      images: { select: { url: true }, take: 1 },
    },
  }).catch((): StockedRow[] => []);

  // Chargement ciblé de crossCode (uniquement les produits dont la DÉCISION en dépend).
  // Erreur DB → map vide : on ne fait jamais échouer la recherche pour un champ d'appoint.
  const loadCrossCodes = async (ids: number[]): Promise<Map<number, string | null>> => {
    if (!ids.length) return new Map();
    const rows = await prisma.product
      .findMany({ where: { id: { in: ids } }, select: { id: true, crossCode: true } })
      .catch((): { id: number; crossCode: string | null }[] => []);
    return new Map(rows.map(r => [r.id, r.crossCode]));
  };

  try {
    const [articlesResult, facets, details] = await T.wrap('tecdoc_fetch', () => Promise.all([
      getArticlesByVehicle({
        kTypeNumber,
        assemblyGroupNodeIds: assemblyGroupNodeId,
        ...DEFAULT_TECDOC_PARAMS,
        page,
        perPage,
      }),
      getAssemblyGroupFacets(kTypeNumber, 'P', 'FR', 'fr').catch(() => []),
      getVehicleDetails(kTypeNumber),
    ]));

    totalFromTecDoc = articlesResult.totalMatchingArticles;
    tecDocArticles  = articlesResult.articles;
    assemblyGroups  = facets;
    vehicleDetails  = details;

    if (details && type === 'ktype') {
      carName = [details.mfrName, details.vehicleModelSeriesName].filter(Boolean).join(' ');
      mfrName = details.mfrName;
    }

    log.info(
      { totalFromTecDoc, fetched: tecDocArticles.length, categories: assemblyGroups.length },
      'TecDoc parallel fetch done',
    );

    if (process.env.TECDOC_DIAG === '1') {
      log.info({
        assemblyGroupNodeId,
        kTypeNumber,
        totalFromTecDoc,
        totalTecDocArticles: tecDocArticles.length,
        fullFetchTriggered: assemblyGroupNodeId !== undefined && totalFromTecDoc > 50 && totalFromTecDoc <= 200,
      }, 'PROD_DIAG: search fetch params');
    }

  } catch (err) {
    if (err instanceof TecDocError) {
      log.warn({ error: err.message, kTypeNumber }, 'TecDoc fetch failed');
      return NextResponse.json({ ok: false, error: err.message }, { status: 502 });
    }
    log.error({ error: err, kTypeNumber }, 'TecDoc unexpected error');
    return NextResponse.json(
      { ok: false, error: 'Erreur lors de la recherche des pièces' },
      { status: 500 },
    );
  }

  // ── Крок 3: Зіставлення зі складом ───────────────────────────────────────

  const oemSet = buildOemSet(tecDocArticles);
  log.info({ totalOemSet: oemSet.size }, 'OEM set built');

  // Числовий код двигуна ("OM 651.955" → "651") — основа для OEM-скорингу та моніторингу
  const enginePrefix = vehicleDetails?.engineCode?.match(/\d{3}/)?.[0];

  // Моніторинг невідповідності OEM↔двигун: якщо жоден артикул не містить коду двигуна
  // у своїх OEM-номерах — можливий хибний TecDoc linkage (напр. A642 для OM651 kType).
  if (assemblyGroupNodeId !== undefined && enginePrefix) {
    const allOems        = tecDocArticles.flatMap(a => a.oemNumbers.map(o => o.articleNumber));
    const hasEngineMatch = allOems.some(o => extractEngineCode(normalize(o)) === enginePrefix);
    if (!hasEngineMatch) {
      log.warn(
        { kTypeNumber, assemblyGroupNodeId, engineCode: vehicleDetails!.engineCode, sampleOems: allOems.slice(0, 10) },
        'OEM mismatch: жоден артикул TecDoc не містить коду двигуна — можливий хибний linkage',
      );
    }
  }

  // OEM з підтвердженим кодом двигуна із вже завантажених статей — "насіння" для fallback:
  // якщо OEM set не дав збігів зі складом, шукаємо TecDoc за одним із цих номерів.
  const engineFamilyOems: string[] = [];
  if (enginePrefix) {
    outer: for (const article of tecDocArticles) {
      for (const oem of article.oemNumbers) {
        const n = normalize(oem.articleNumber);
        const code = extractEngineCode(n);
        if (code === enginePrefix && !engineFamilyOems.includes(n)) {
          engineFamilyOems.push(n);
          if (engineFamilyOems.length >= 10) break outer;
        }
      }
    }
  }

  let stockResults: StockProduct[] = [];

  // На цьому кроці Prisma вже виконалась паралельно з TecDoc
  const [allStocked, ktypeOverrides] = await T.wrap('db_stock_override', () => Promise.all([
    prismaPromise,
    prisma.productKtypeOverride.findMany({
      where:  { kTypeNumber },
      select: { productId: true, status: true },
    }),
  ]));
  const ktypeOverrideMap = new Map(ktypeOverrides.map(o => [o.productId, o.status]));
  for (const ov of ktypeOverrides) {
    log.info({ productId: ov.productId, kTypeNumber, status: ov.status }, 'KTYPE_OVERRIDE applied');
  }

  try {
    log.info({ totalStocked: allStocked.length }, 'Stock products loaded');

    const toStockProduct = (p: StockedRow, compatibilityUncertain = false): StockProduct => ({
      id: p.id,
      sku: p.sku,
      title: p.title,
      price: typeof p.price === 'number' ? p.price : parseFloat(p.price.toString()),
      slug: p.slug,
      quantityStore: p.quantityStore,
      quantityStock: p.quantityStock,
      imageUrl: p.images[0]?.url,
      categoryId: p.categoryId,
      compatibilityUncertain,
    });

    // ── MATCHING_V2 (флаг) — уніфікований ланцюг (той самий рушій, що /api/category/products) ──
    // МІГРАЦІЯ V4 (2026-07-16): класифікація ПО КАТЕГОРІЇ (nodeId за slug + classifyStockV4), точно як
    // /api/category/products. Замість одного classifyStockBinary(nodeIds=[]) на весь стік → сторінка-плака
    // і сторінка-категорія КОНВЕРГУЮТЬ (shadow: 78% комбо розбіжних → 0%). Конвергенція йде від рушія V4
    // (98,4% стоку = канал v4_pair, nodeId-НЕЗАЛЕЖНИЙ); nodeId за-категорією лишається гардом залишку
    // v3_fallback (~1,6%), щоб тримати його в лінії зі сторінкою-категорією. Групування по slug дає КОЖНІЙ
    // групі один slug → sensitiveOf / genericIdsOf / nodeId когерентні (як /api/category/products).
    // Док: docs/V4_MIGRATION_SEARCH_RESULTS_SHADOW_2026-07-16.md.
    if (MATCHING_V2()) {
      // Les slugs sont résolus AVANT le partitionnement : « universel » se décide désormais sur
      // l'union slug ∪ id ∪ chimie (source unique), et non plus sur la seule liste d'ids locale.
      const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
      const slugByCatId = new Map(cats.map(c => [c.id, c.slug]));
      const slugOf = (p: StockedRow): string => slugByCatId.get(p.categoryId) ?? '';

      const universalV2 = allStocked.filter(p => isUniversalCategory(slugOf(p), p.categoryId)).map(p => toStockProduct(p));
      const specific = allStocked.filter(p => !isUniversalCategory(slugOf(p), p.categoryId));
      const byId = new Map(specific.map(p => [p.id, p]));

      // Observabilité : désaccords slug ↔ id, pour réconcilier les listes sur des données réelles.
      // L'union tranche déjà (aucun produit masqué) ; ce log sert seulement au nettoyage futur.
      const mismatches = new Map<string, string>();
      for (const p of allStocked) {
        const m = auditUniversalMismatch(slugOf(p), p.categoryId);
        if (m) mismatches.set(`${slugOf(p)}|${p.categoryId}`, m);
      }
      if (mismatches.size) log.info({ mismatches: [...mismatches].slice(0, 30), total: mismatches.size }, 'UNIVERSAL_MISMATCH slug↔id');

      const bySlug = new Map<string, typeof specific>();
      for (const p of specific) {
        const slug = slugByCatId.get(p.categoryId) ?? '';
        (bySlug.get(slug) ?? bySlug.set(slug, []).get(slug)!).push(p);
      }
      // engineIds раз на авто (classifyStockV4 інакше зробить refetch по кожній категорії).
      const engineIds = await getEngineIds(kTypeNumber).catch(() => [] as number[]);
      const v4on = MATCHING_V4();

      // ── crossCode À LA DEMANDE (les chemins sont désormais connus : slug + identité pair-based) ──
      // v4on : seuls v3_fallback + excluded_chemistry le consomment (decideBinary → getRefs). v4PathOf ne
      // lit que sku/code/slug → l'appeler avec crossCode:null est exact. v4 OFF : classifyStockBinary
      // traite TOUT le stock par OE → il faut crossCode partout (comportement d'avant, intact).
      const needCrossIds: number[] = [];
      for (const [slug, group] of bySlug) {
        for (const p of group) {
          if (!v4on || v4PathOf({ id: p.id, sku: p.sku, code: p.code, crossCode: null, title: p.title }, slug).path !== 'v4_pair') {
            needCrossIds.push(p.id);
          }
        }
      }
      const crossById = await loadCrossCodes(needCrossIds);
      const crossOf = (id: number): string | null => crossById.get(id) ?? null;

      // Descriptions À LA DEMANDE, uniquement pour les catégories à chips : elles alimentent la 3e source
      // de cotes du facet (nos propres fiches — seule source pour les pièces Shafer, absentes de TecDoc).
      // Ciblé de la même façon que crossCode, pour ne pas réintroduire un transfert massif.
      const chipIds = [...bySlug].filter(([slug]) => isBrakeVariantSlug(slug)).flatMap(([, g]) => g.map(p => p.id));
      const descById = chipIds.length
        ? new Map((await prisma.product.findMany({ where: { id: { in: chipIds } }, select: { id: true, description: true } })
            .catch((): { id: number; description: string | null }[] => [])).map(r => [r.id, r.description]))
        : new Map<number, string | null>();
      log.info({ stock: specific.length, crossCodeLoaded: needCrossIds.length }, 'crossCode lazy-load');
      // ── PRE-WARM продуктивності (обов'язково для сторінки-плаки, ~90 категорій) ──────────────
      // Один комбінований мережевий виклик getLinkedLegacyIds на ВЕСЬ véhicule (чанк 1000 всередині)
      // заповнює кеш memLinked за kType ПЕРЕД циклом → per-category classifyStockV4 читає з кешу,
      // 0 мережевих викликів на категорію. Без цього ~90 категорій × 1 виклик ПОСЛІДОВНО = 20-40с
      // (сторінка-категорія швидка бо 1 категорія/запит; сторінка-плака охоплює всі). Стосується лише
      // каналу v4_pair (v4on); v3_fallback (~1,6%) лишається як є. Кандидати = ідентичність pair-based.
      if (v4on) {
        const candSet = new Set<number>();
        for (const p of specific) {
          // productIdentity ne lit que sku/code (index pair-based) → crossCode inutile ici.
          const { primary, tolerant } = productIdentity({ id: p.id, sku: p.sku, code: p.code, crossCode: null, title: p.title });
          for (const id of primary) candSet.add(id);
          for (const id of tolerant) candSet.add(id);
        }
        // Reverse-join getLinkedLegacyIds chunké EN SÉRIE domine le cold (~60s pour ~24k candidats catalogue).
        // Chunks de 1000 en PARALLÈLE BORNÉ (pool 8) → ~6× plus rapide (offline 60→10s), set linked IDENTIQUE.
        // Pool borné = doux pour TecAlliance (pas de rafale de 25 appels d'un coup). Warm ensuite = cache mémoire.
        const uniq = [...candSet];
        const CHUNK = 1000, POOL = 8;
        const chunks: number[][] = [];
        for (let i = 0; i < uniq.length; i += CHUNK) chunks.push(uniq.slice(i, i + CHUNK));
        await T.wrap('linked_set', async () => {
          for (let i = 0; i < chunks.length; i += POOL) {
            await Promise.all(chunks.slice(i, i + POOL).map(c => getLinkedLegacyIds(kTypeNumber, c, engineIds).catch(() => {})));
          }
        });
      }
      // Пре-прогрів дерева assembly-group (перший resolveNodeIds тягне getAssemblyGroupFacets, далі кеш)
      // → безпечно розпаралелити категорії нижче без гонки на кеш фасетів.
      await resolveNodeIds(kTypeNumber, bySlug.keys().next().value ?? '').catch(() => ({ nodeIds: [] as number[] }));
      // Категорії паралельно: після pre-warm кожна ітерація читає кеш (getLinkedLegacyIds + фасети) → CPU-bound.
      const brakeOn = BRAKE_VARIANT_FILTER();
      const oeGateOn = MATCHING_OE_GATE();
      const perCat = await T.wrap('classify', () => Promise.all([...bySlug].map(async ([slug, group]) => {
        const { nodeIds } = await resolveNodeIds(kTypeNumber, slug).catch(() => ({ nodeIds: [] as number[] }));
        const shaped = group.map(p => ({ id: p.id, sku: p.sku, code: p.code, crossCode: crossOf(p.id), title: p.title }));
        const opts = { engineIds, sensitiveOf: () => isSensitiveSlug(slug), genericIdsOf: () => genericIdsForSlug(slug) };
        const results = v4on
          ? await classifyStockV4(kTypeNumber, nodeIds, shaped, slug, opts)
          : await classifyStockBinary(kTypeNumber, nodeIds, shaped, opts);
        // Бінарно: показано = compatible. Override 'incompatible' ховає; 'compatible' примусово показує.
        const compatEntries: Array<{ prod: typeof shaped[number]; forced: boolean }> = [];
        for (const r of results) {
          const ov = ktypeOverrideMap.get(r.product.id);
          if (ov !== 'incompatible' && (r.decision.compatible || ov === 'compatible')) {
            compatEntries.push({ prod: r.product, forced: ov === 'compatible' });
          }
        }
        // Gate OE (flag off = inchangé) : cache la sur-largeur (montré via jumeau sans OE), sauf allowlist forcé.
        let hidden = new Set<number>();
        if (oeGateOn && isOeGateSlug(slug) && compatEntries.length) {
          hidden = await oeGateHidden(compatEntries.map(e => e.prod), kTypeNumber, nodeIds, engineIds);
        }
        const out: StockProduct[] = [];
        const compat: typeof shaped = [];
        for (const e of compatEntries) {
          if (hidden.has(e.prod.id) && !e.forced) continue;
          out.push(toStockProduct(byId.get(e.prod.id)!, false));
          compat.push(e.prod);
        }
        // Facet freinage (flag off = rien) : variantes par slug, filtrage côté client via productIds (0 re-fetch).
        let variants: BrakeVariant[] | undefined;
        if (brakeOn && isBrakeVariantSlug(slug) && compat.length) {
          const withDesc = compat.map(p => ({ ...p, description: descById.get(p.id) ?? null }));
          variants = (await brakeVariantFacet(withDesc, kTypeNumber, nodeIds, null, engineIds)).variants;
        }
        return { slug, out, variants };
      })));
      const specificV2 = perCat.flatMap(x => x.out);
      const brakeVariantsBySlug: Record<string, BrakeVariant[]> = {};
      for (const x of perCat) if (x.variants?.length) brakeVariantsBySlug[x.slug] = x.variants;
      const bodyV2 = {
        ok: true, kTypeNumber, allVehicles,
        vehicle: { carName, mfrName, details: vehicleDetails },
        assemblyGroups, totalFromTecDoc,
        // mfrId / genericArticleId / legacyArticleId retirés : aucun rendu ne les lit (CatalogArticleCard
        // n'utilise que imageUrl, genericArticleDescription, mfrName, articleNumber ; dataSupplierId sert
        // de clé React et RESTE). Identifiants internes TecDoc → inutiles au navigateur.
        catalogResults: tecDocArticles.map(a => ({ dataSupplierId: a.dataSupplierId, articleNumber: a.articleNumber, mfrName: a.mfrName, genericArticleDescription: a.genericArticleDescription ?? '', imageUrl: a.imageUrl })),
        stockResults: [...universalV2, ...specificV2],
        visQuotaRemaining,
        ...(Object.keys(brakeVariantsBySlug).length ? { brakeVariants: brakeVariantsBySlug } : {}),
      } as UnifiedSearchResponse;
      log.info({ timing: T.toObject(), stock: bodyV2.stockResults.length }, 'PERF search/results');
      return NextResponse.json(bodyV2, { status: 200, headers: { 'Cache-Control': 'no-store', 'Server-Timing': T.header() } });
    }

    // Катего́рії без прив'язки до авто — завжди повний склад.
    // Chemin legacy : les slugs ne sont pas résolus ici → décision sur l'id seul (comportement d'avant).
    const universalStock = allStocked
      .filter(p => isUniversalCategory(null, p.categoryId))
      .map(p => toStockProduct(p));

    // Chemin LEGACY (MATCHING_V2 off) : le scoring OE lit crossCode sur TOUT le stock spécifique →
    // chargement complet ici (pas de canal pair-based pour le restreindre). Mort en prod (les préréglages
    // v4_0/v4_1 imposent v2=true) ; conservé à l'identique derrière le flag.
    const legacySpecific = allStocked.filter(p => !isUniversalCategory(null, p.categoryId));
    const legacyCross = await loadCrossCodes(legacySpecific.map(p => p.id));
    const legacySpecificWithCross = legacySpecific.map(p => ({ ...p, crossCode: legacyCross.get(p.id) ?? null }));

    const scoreSpecific = (set: Set<string>) =>
      legacySpecificWithCross
        .map(p => ({ p, score: matchAndScoreOemSet(p, set, enginePrefix) }))
        .filter(x => x.score >= 0); // -1 = немає збігу

    let scoredSpecific = scoreSpecific(oemSet);

    // OEM fallback: якщо немає підтверджених збігів (score ≥ 1) і відомий код двигуна —
    // шукаємо TecDoc за OEM двигуна (з кешу або з префіксу), додаємо нові cross-ref і перераховуємо.
    // Тригер: або нема жодного збігу, або всі збіги — несумісний двигун (score === 0).
    const noConfirmedMatch = scoredSpecific.length === 0 || scoredSpecific.every(x => x.score === 0);
    // Якщо engineFamilyOems порожній (TecDoc не повернув OEM з префіксом двигуна),
    // будуємо пошуковий OEM з префіксу двигуна напряму.
    const fallbackOem = engineFamilyOems[0] ?? (enginePrefix ? `A${enginePrefix}` : null);

    if (noConfirmedMatch && enginePrefix && fallbackOem) {
      const fallbackArticles = await searchArticlesByOem(fallbackOem, {
        kTypeNumber,
        assemblyGroupNodeIds: assemblyGroupNodeId,
      }).catch((err: unknown) => {
        log.warn(
          { error: err instanceof Error ? err.message : err, fallbackOem },
          'OEM fallback search failed',
        );
        return [] as TecDocArticle[];
      });

      let newOemsAdded = 0;
      for (const oem of buildOemSet(fallbackArticles)) {
        if (!oemSet.has(oem)) { oemSet.add(oem); newOemsAdded++; }
      }
      log.info(
        { kTypeNumber, enginePrefix, fallbackOem, newOemsAdded, noConfirmedMatch },
        'OEM fallback triggered',
      );

      if (newOemsAdded > 0) scoredSpecific = scoreSpecific(oemSet);
    }

    // Ручні override — виправляють прогалини TecDoc без зміни стандартного OEM-флоу.
    scoredSpecific.sort((a, b) => b.score - a.score);

    const oemMatchedIds  = new Set(scoredSpecific.filter(x => x.score >= 1).map(x => x.p.id));
    const stockedById    = new Map(allStocked.map(p => [p.id, p] as [number, typeof p]));

    const specificFiltered = [
      ...scoredSpecific
        .filter(x => x.score >= 1 && ktypeOverrideMap.get(x.p.id) !== 'incompatible')
        .map(x => toStockProduct(x.p)),
      ...ktypeOverrides
        .filter(o => o.status === 'compatible' && !oemMatchedIds.has(o.productId))
        .map(o => stockedById.get(o.productId))
        .filter((p): p is NonNullable<typeof p> => p !== undefined)
        .map(p => toStockProduct(p)),
      // Депріоритезація score=0 — у кінці, не виключаємо (див. route catégorie для деталей).
      // ОСТАТОЧНЕ: постійна поведінка. Patrik підтвердив, що TecAlliance не звіряє OEM поштучно
      //   на боці постачальника → декалаж OEM/kType структурний, не поодинокий.
      // compatibilityUncertain=true → badge "compatibilité à vérifier" на фронті.
      ...scoredSpecific
        .filter(x => x.score === 0 && ktypeOverrideMap.get(x.p.id) !== 'incompatible')
        .map(x => toStockProduct(x.p, true)),
    ];

    stockResults = [...universalStock, ...specificFiltered];

    if (process.env.TECDOC_DIAG === '1') {
      const articleNumberSet = new Set(
        tecDocArticles.map(a => normalize(a.articleNumber)),
      );
      const oemNumberSet = new Set(
        tecDocArticles.flatMap(a => a.oemNumbers.map(o => normalize(o.articleNumber))),
      );
      const diagMatchTrace = scoredSpecific
        .map(({ p, score }) => {
          if (score < 0) return null;
          const matchedRefs = getRefs(p)
            .map(r => normalize(r))
            .filter(n => oemSet.has(n))
            .map(n => ({
              ref:        n,
              provenance: (articleNumberSet.has(n) && oemNumberSet.has(n)) ? 'both'
                        : articleNumberSet.has(n) ? 'articleNumber'
                        : 'oemNumber',
            }));
          return { id: p.id, sku: p.sku, score, matchedRefs: matchedRefs.slice(0, 6) };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      log.info({
        kTypeNumber,
        assemblyGroupNodeId,
        enginePrefix,
        oemSetSize:           oemSet.size,
        articleNumberSetSize: articleNumberSet.size,
        oemNumberSetSize:     oemNumberSet.size,
        totalStocked:         allStocked.length,
        matchedCount:         diagMatchTrace.length,
        diagMatchTrace,
      }, 'PROD_DIAG: search match trace');
    }

    log.info(
      { universalCount: universalStock.length, specificCount: specificFiltered.length },
      'Stock split done',
    );
  } catch (err) {
    log.error({ error: err }, 'Prisma stock lookup error (non-fatal)');
  }

  // ── Крок 4: Формування відповіді ─────────────────────────────────────────

  const response: UnifiedSearchResponse = {
    ok: true,
    kTypeNumber,
    allVehicles,
    vehicle: {
      carName,
      mfrName,
      details: vehicleDetails,
    },
    assemblyGroups,
    totalFromTecDoc,
    catalogResults: tecDocArticles.map(a => ({
      dataSupplierId:            a.dataSupplierId,   // clé React côté front
      articleNumber:             a.articleNumber,
      mfrName:                   a.mfrName,
      genericArticleDescription: a.genericArticleDescription ?? '',
      imageUrl:                  a.imageUrl,
    })),
    stockResults,
    visQuotaRemaining,
  };

  log.info(
    { kTypeNumber, totalFromTecDoc, stock: stockResults.length, categories: assemblyGroups.length },
    'Unified search done',
  );

  return NextResponse.json(response, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}
