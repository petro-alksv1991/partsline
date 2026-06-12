/**
 * POST /api/search/results
 *
 * Уніфікований пошуковий бекенд — обробляє пошуки за номерним знаком, VIN та ktype.
 *
 * Тіло запиту: { type: 'plate'|'vin'|'ktype', q: string, page?, perPage?, assemblyGroupNodeId? }
 *
 * Флоу:
 *  1. Визначення kTypeNumber  — plate → VIS resolvePlate, vin → VIS resolveVin, ktype → parseInt
 *  2. Паралельний запит       — артикули TecDoc + фасети груп збірки + деталі авто
 *  3. Зіставлення зі складом  — Prisma in-memory OEM cross-match
 *  4. Повернення уніфікованого JSON
 */

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { resolvePlate, resolveVin, VISError, type VISVehicle } from '@/lib/vis';
import {
  getArticlesByVehicle,
  getAssemblyGroupFacets,
  getVehicleDetails,
  TecDocError,
  type VehicleDetails,
} from '@/lib/tecdoc';
import { buildOemSet, matchesOemSet } from '@/lib/oem-match';

export const runtime = 'nodejs';

// Категорії універсальних товарів — не фільтруються по авто
const UNIVERSAL_CATEGORY_IDS = new Set([
  40,  // Lubrifiants
  41, 42, 43, 44, 45, 46, 47, 127, 128, 129,  // Lubrifiants children
  98,  // Essuie-glaces
  99, 100, 101,  // Essuie-glaces children
  104, // Carrosserie (nettoyants/absorbants)
  105, 106, 107, // Carrosserie children
]);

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
    dataSupplierId: number;
    articleNumber: string;
    mfrId: number;
    mfrName: string;
    genericArticleDescription: string;
    genericArticleId: number;
    legacyArticleId: number;
    imageUrl?: string;
  }>;
  stockResults: StockProduct[];
}

// ─── POST обробник ────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const t0  = Date.now();
  const log = logger.child({ handler: 'POST /api/search/results' });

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
  let allVehicles: VISVehicle[] = [];

  const tVis0 = Date.now();
  try {
    if (type === 'ktype') {
      kTypeNumber = parseInt(q.trim(), 10);
      if (isNaN(kTypeNumber)) {
        return NextResponse.json({ ok: false, error: 'ktype must be a number' }, { status: 400 });
      }
      allVehicles = [{ kTypeNumber, carName, mfrName, firstCountry: 'FR' }];
    } else if (type === 'plate') {
      allVehicles = await resolvePlate(q.trim());
      if (allVehicles.length === 0) {
        return NextResponse.json(
          { ok: false, error: 'Véhicule non trouvé pour cette plaque' },
          { status: 404 },
        );
      }
      kTypeNumber = allVehicles[0].kTypeNumber;
      carName     = allVehicles[0].carName;
      mfrName     = allVehicles[0].mfrName;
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
  const visMs = Date.now() - tVis0;

  // ── Крок 2: Паралельний запит TecDoc ─────────────────────────────────────

  let totalFromTecDoc = 0;
  let tecDocArticles: Awaited<ReturnType<typeof getArticlesByVehicle>>['articles'] = [];
  let assemblyGroups: Array<{ assemblyGroupNodeId: number; assemblyGroupName: string; count: number }> = [];
  let vehicleDetails: VehicleDetails | null = null;

  // Prisma stock query démarre en parallèle avec TecDoc — pas de dépendance entre eux
  type StockedRow = {
    id: number; sku: string | null; title: string; price: unknown; slug: string;
    quantityStore: number; quantityStock: number;
    crossCode: string | null; code: string | null; categoryId: number;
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
      crossCode: true, code: true, categoryId: true,
      images: { select: { url: true }, take: 1 },
    },
  }).catch((): StockedRow[] => []);

  const tTecDoc0 = Date.now();
  try {
    const [articlesResult, facets, details] = await Promise.all([
      getArticlesByVehicle({
        kTypeNumber,
        assemblyGroupNodeIds: assemblyGroupNodeId,
        articleCountry: 'FR',
        lang: 'fr',
        page,
        perPage,
      }),
      getAssemblyGroupFacets(kTypeNumber, 'P', 'FR', 'fr').catch(() => []),
      getVehicleDetails(kTypeNumber),
    ]);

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
  const tecDocMs = Date.now() - tTecDoc0;

  // ── Крок 3: Зіставлення зі складом ───────────────────────────────────────

  const tOem0 = Date.now();
  const oemSet = buildOemSet(tecDocArticles);
  log.info({ totalOemSet: oemSet.size }, 'OEM set built');

  let stockResults: StockProduct[] = [];

  // prismaPromise a tourné en parallèle avec TecDoc — await récupère le résultat déjà prêt
  const tPrisma0 = Date.now();
  const allStocked = await prismaPromise;
  const prismaMs   = Date.now() - tPrisma0;

  try {
    log.info({ totalStocked: allStocked.length }, 'Stock products loaded');

    const toStockProduct = (p: StockedRow): StockProduct => ({
      id: p.id,
      sku: p.sku,
      title: p.title,
      price: typeof p.price === 'number' ? p.price : parseFloat(p.price.toString()),
      slug: p.slug,
      quantityStore: p.quantityStore,
      quantityStock: p.quantityStock,
      imageUrl: p.images[0]?.url,
      categoryId: p.categoryId,
    });

    // Категорії без прив'язки до авто — завжди повний склад
    const universalStock = allStocked
      .filter(p => UNIVERSAL_CATEGORY_IDS.has(p.categoryId))
      .map(toStockProduct);

    // Категорії запчастин — фільтр по OEM-номерах
    const specificFiltered = allStocked
      .filter(p => !UNIVERSAL_CATEGORY_IDS.has(p.categoryId))
      .filter(p => matchesOemSet(p, oemSet))
      .map(toStockProduct);

    // Fallback: немає OEM-збігів → повернути весь відповідний склад
    const matchedSpecific = specificFiltered.length > 0
      ? specificFiltered
      : allStocked.filter(p => !UNIVERSAL_CATEGORY_IDS.has(p.categoryId)).map(toStockProduct);

    stockResults = [...universalStock, ...matchedSpecific];

    const oemMs    = Date.now() - tOem0;
    const totalMs  = Date.now() - t0;

    console.log('PERF search:', {
      type,
      kTypeNumber,
      visMs,
      tecDocMs,
      prismaMs,
      oemMs,
      totalMs,
      tecDocArticles: tecDocArticles.length,
      oemSetSize:     oemSet.size,
      stockTotal:     allStocked.length,
      stockMatched:   stockResults.length,
    });

    log.info(
      { universalCount: universalStock.length, specificCount: matchedSpecific.length },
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
      dataSupplierId:           a.dataSupplierId,
      articleNumber:            a.articleNumber,
      mfrId:                    a.mfrId,
      mfrName:                  a.mfrName,
      genericArticleDescription: a.genericArticleDescription ?? '',
      genericArticleId:         a.genericArticleId ?? 0,
      legacyArticleId:          a.legacyArticleId || 0,
      imageUrl:                 a.imageUrl,
    })),
    stockResults,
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
