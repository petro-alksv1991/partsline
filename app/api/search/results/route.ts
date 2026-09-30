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
  TecDocError,
  DEFAULT_TECDOC_PARAMS,
  type VehicleDetails,
} from '@/lib/tecdoc';
import { getMatchingConfig } from '@/lib/matching/config';
import { brakeVariantFacet, isBrakeVariantSlug } from '@/lib/matching/brake-variant-facet';
import type { BrakeVariant } from '@/lib/matching/brake-variants';
import { isUniversalCategory } from '@/lib/matching/universal';
import { resolveNodeIds } from '@/lib/category-match';
import { crossCodeMatches } from '@/lib/matching/vehicle-oem';
import { readVehicleOemSet } from '@/lib/matching/vehicle-oem-cache';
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
  let vehicleOems = new Set<string>();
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

  const oemGate = await readVehicleOemSet(kTypeNumber);
  if (oemGate.status === 'pending') {
    return NextResponse.json({ ok: true, pending: true, kTypeNumber });
  }
  if (oemGate.status === 'error') {
    return NextResponse.json(
      { ok: false, error: 'Erreur lors de la recherche' },
      { status: 502 },
    );
  }
  vehicleOems = oemGate.numbers;

  // ── Крок 2: Паралельний запит TecDoc ─────────────────────────────────────

  let totalFromTecDoc = 0;
  let tecDocArticles: Awaited<ReturnType<typeof getArticlesByVehicle>>['articles'] = [];
  let assemblyGroups: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }> = [];
  let vehicleDetails: VehicleDetails | null = null;

  // Prisma запускається паралельно з TecDoc — між ними немає залежності
  // crossCode absent de ce SELECT (colonne lourde). Chargé ensuite pour le stock non universel :
  // le verdict est l'intersection avec le set OEM de la marque du véhicule.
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
    const rows = await prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, crossCode: true },
    });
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

  // ── Крок 3: Зіставлення зі складом (crossCode × кеш OEM марки) ─────────────

  let stockResults: StockProduct[] = [];
  let brakeVariantsBySlug: Record<string, BrakeVariant[]> = {};

  // На цьому кроці Prisma вже виконалась паралельно з TecDoc
  const allStocked = await T.wrap('db_stock', () => prismaPromise);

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

      const cats = await prisma.category.findMany({ select: { id: true, slug: true } });
      const slugByCatId = new Map(cats.map(c => [c.id, c.slug]));
      const slugOf = (p: StockedRow): string => slugByCatId.get(p.categoryId) ?? '';

      const universalV2 = allStocked.filter(p => isUniversalCategory(slugOf(p), p.categoryId)).map(p => toStockProduct(p));
      const specific = allStocked.filter(p => !isUniversalCategory(slugOf(p), p.categoryId));
      const byId = new Map(specific.map(p => [p.id, p]));
      const crossById = await loadCrossCodes(specific.map(p => p.id));

      const matched = specific.filter(p =>
        crossCodeMatches(crossById.get(p.id) ?? null, vehicleOems),
      );

      const brakeOn = getMatchingConfig().brakeVariantFilter;
      const bySlug = new Map<string, typeof matched>();
      for (const p of matched) {
        const slug = slugOf(p);
        (bySlug.get(slug) ?? bySlug.set(slug, []).get(slug)!).push(p);
      }
      if (brakeOn) {
        const chipGroups = [...bySlug].filter(([slug]) => isBrakeVariantSlug(slug));
        const descIds = chipGroups.flatMap(([, g]) => g.map(p => p.id));
        const descById = descIds.length
          ? new Map((await prisma.product.findMany({ where: { id: { in: descIds } }, select: { id: true, description: true } })
              .catch((): { id: number; description: string | null }[] => [])).map(r => [r.id, r.description]))
          : new Map<number, string | null>();
        for (const [slug, group] of chipGroups) {
          const { nodeIds } = await resolveNodeIds(kTypeNumber, slug).catch(() => ({ nodeIds: [] as number[] }));
          const shaped = group.map(p => ({
            id: p.id,
            sku: p.sku,
            code: p.code,
            crossCode: crossById.get(p.id) ?? null,
            title: p.title,
            description: descById.get(p.id) ?? null,
          }));
          const variants = (await brakeVariantFacet(shaped, kTypeNumber, nodeIds, null)).variants;
          if (variants.length) brakeVariantsBySlug[slug] = variants;
        }
      }

      stockResults = [...universalV2, ...matched.map(p => toStockProduct(byId.get(p.id)!))];
      log.info({ universal: universalV2.length, matched: matched.length, oems: vehicleOems.size }, 'vehicle OEM stock filter');
  } catch (err) {
    log.error({ error: err }, 'Prisma stock lookup error');
    return NextResponse.json(
      { ok: false, error: 'Erreur lors de la recherche' },
      { status: 500 },
    );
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
    ...(Object.keys(brakeVariantsBySlug).length ? { brakeVariants: brakeVariantsBySlug } : {}),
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
