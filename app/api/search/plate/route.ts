// GET  /api/search/plate?q=<рядок> — локальний текстовий пошук продуктів (Prisma)
// POST /api/search/plate { plate, assemblyGroupNodeId?, page?, perPage? }
//   — повний TecDoc флоу: FR номер → VIS → kTypeNumber → артикули → зіставлення складу

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { resolvePlate, VISError } from '@/lib/vis';
import { getArticlesByVehicle, TecDocError, DEFAULT_TECDOC_PARAMS } from '@/lib/tecdoc';
import { normalize, getRefs, buildOemSet } from '@/lib/oem-match';

export const runtime = 'nodejs';

// ─── Shared helpers ───────────────────────────────────────────────────────────

function extractQuery(raw: string): string {
  if (!raw) return '';
  const q = raw.trim();
  try {
    if (/^https?:\/\//i.test(q)) {
      const u = new URL(q);
      let slug = u.pathname.split('/').filter(Boolean).pop() || '';
      slug = slug.replace(/\.[a-z0-9]+$/i, '');
      return slug || q;
    }
  } catch {}
  return q;
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface PostSearchRequest {
  plate: string;
  assemblyGroupNodeId?: number;
  page?: number;
  perPage?: number;
}

interface StockProduct {
  id: number;
  sku: string | null;
  title: string;
  price: number;
  slug: string;
  quantityStore: number;
  quantityStock: number;
  imageUrl?: string;
}

interface TecDocSearchResult {
  ok: true;
  kTypeNumber: number;
  vehicle: { carName: string; mfrName: string };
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

// ─── GET — local product search (unchanged) ───────────────────────────────────

/*export async function GET(req: Request) {
  const log = logger.child({ handler: 'GET /api/search/plate' });
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get('q') || searchParams.get('query') || '';
  const q = extractQuery(raw);

  log.info({ params: { q } }, 'Plate search');

  if (!q) {
    return NextResponse.json(
      { ok: true, items: [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    const variants = Array.from(
      new Set([
        q,
        q.replace(/[-_ ]/g, ''),
        q.toLowerCase(),
        q.toLowerCase().replace(/[-_ ]/g, ''),
      ])
    ).filter(Boolean);

    const ors = variants.flatMap((v) => [
      { title: { contains: v, mode: 'insensitive' as const } },
      { description: { contains: v, mode: 'insensitive' as const } },
      { slug: { contains: v, mode: 'insensitive' as const } },
    ]);

    const items = await prisma.product.findMany({
      where: { OR: ors },
      select: { id: true, slug: true, title: true, description: true },
      take: 24,
      orderBy: { title: 'asc' },
    });

    log.info({ result: { count: items.length, q } }, 'Plate search done');
    return NextResponse.json(
      { ok: true, items },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    log.error({ error: message, params: { q } }, 'Plate search failed');
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}*/

// ─── POST — TecDoc full flow ──────────────────────────────────────────────────

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/search' });

  // 1. Parse and validate body
  let body: PostSearchRequest;
  try {
    body = (await req.json()) as PostSearchRequest;
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON body' }, { status: 400 });
  }

  const { plate, assemblyGroupNodeId, page = 1, perPage = 50 } = body;

  if (!plate || typeof plate !== 'string' || plate.trim().length === 0) {
    return NextResponse.json(
      { ok: false, error: 'Missing or invalid field: plate' },
      { status: 400 }
    );
  }

  log.info({ params: { plate, assemblyGroupNodeId, page, perPage } }, 'TecDoc search start');

  // 2. VIS: plate → kTypeNumber
  let kTypeNumber: number;
  let carName: string;
  let mfrName: string;

  try {
    const [vehicle] = await resolvePlate(plate.trim());
    kTypeNumber = vehicle.kTypeNumber;
    carName = vehicle.carName;
    mfrName = vehicle.mfrName;
    log.info({ kTypeNumber, carName, mfrName }, 'VIS resolved');
  } catch (err) {
    if (err instanceof VISError) {
      const status = err.statusCode === 404 ? 404 : 502;
      log.warn({ error: err.message, plate }, 'VIS resolution failed');
      return NextResponse.json({ ok: false, error: err.message }, { status });
    }
    log.error({ error: err, plate }, 'VIS unexpected error');
    return NextResponse.json(
      { ok: false, error: 'Internal error during plate resolution' },
      { status: 500 }
    );
  }

  // 3. TecDoc: kTypeNumber → articles
  let totalFromTecDoc: number;
  let tecDocArticles: Awaited<ReturnType<typeof getArticlesByVehicle>>['articles'];

  try {
    const result = await getArticlesByVehicle({
      kTypeNumber,
      assemblyGroupNodeIds: assemblyGroupNodeId,
      ...DEFAULT_TECDOC_PARAMS,
      page,
      perPage,
    });
    totalFromTecDoc = result.totalMatchingArticles;
    tecDocArticles = result.articles;
    log.info({ totalFromTecDoc, fetched: tecDocArticles.length }, 'TecDoc articles fetched');
  } catch (err) {
    if (err instanceof TecDocError) {
      log.warn({ error: err.message, kTypeNumber }, 'TecDoc fetch failed');
      return NextResponse.json({ ok: false, error: err.message }, { status: 502 });
    }
    log.error({ error: err, kTypeNumber }, 'TecDoc unexpected error');
    return NextResponse.json(
      { ok: false, error: 'Internal error during parts lookup' },
      { status: 500 }
    );
  }

  // 4. Зіставлення зі складом — OEM set з TecDoc + Prisma паралельно

  const allOemNumbers = buildOemSet(tecDocArticles);

  log.info({
    totalArticles:          tecDocArticles.length,
    totalOemSet:            allOemNumbers.size,
    sampleOemSet:           Array.from(allOemNumbers).slice(0, 10),
  }, 'OEM set built');

  let stockResults: StockProduct[] = [];

  try {
    const compatibleProducts = await prisma.product.findMany({
      where: {
        isActive: true,
        OR: [{ quantityStore: { gt: 0 } }, { quantityStock: { gt: 0 } }],
      },
      select: {
        id: true, sku: true, title: true, price: true, slug: true,
        quantityStore: true, quantityStock: true,
        crossCode: true, code: true,
        images: { select: { url: true }, take: 1 },
      },
    });

    log.info({ totalProductsWithStock: compatibleProducts.length }, 'Products with stock retrieved');

    stockResults = compatibleProducts
      .filter(product => {
        for (const ref of getRefs(product)) {
          if (allOemNumbers.has(normalize(ref))) {
            log.info({ productSku: product.sku, matchedRef: ref }, 'STOCK MATCH FOUND');
            return true;
          }
        }
        return false;
      })
      .map(product => ({
        id: product.id,
        sku: product.sku,
        title: product.title,
        price: typeof product.price === 'number' ? product.price : parseFloat(product.price.toString()),
        slug: product.slug,
        quantityStore: product.quantityStore,
        quantityStock: product.quantityStock,
        imageUrl: product.images[0]?.url,
      }));

    log.info({ compatibleStockCount: stockResults.length }, 'Compatible stock products found');

    // STEP 4: Fallback - if no OEM matches, show ALL stock products
    if (stockResults.length === 0) {
      stockResults = compatibleProducts.map(product => ({
        id: product.id,
        sku: product.sku,
        title: product.title,
        price: typeof product.price === 'number' ? product.price : parseFloat(product.price.toString()),
        slug: product.slug,
        quantityStore: product.quantityStore,
        quantityStock: product.quantityStock,
        imageUrl: product.images[0]?.url,
      }));
      log.info({ fallbackCount: stockResults.length }, 'No OEM match — showing all stock as fallback');
    }
  } catch (err) {
    // Non-fatal: continue without stock results
    log.error({ error: err }, 'Prisma stock lookup error (non-fatal)');
    stockResults = [];
  }

  // 5. Build response with TWO separate result arrays
  const response: TecDocSearchResult = {
    ok: true,
    kTypeNumber,
    vehicle: { carName, mfrName },
    totalFromTecDoc,
    catalogResults: tecDocArticles.map(article => ({
      dataSupplierId: article.dataSupplierId,
      articleNumber: article.articleNumber,
      mfrId: article.mfrId,
      mfrName: article.mfrName,
      genericArticleDescription: article.genericArticleDescription ?? '',
      genericArticleId: article.genericArticleId ?? 0,
      legacyArticleId: article.legacyArticleId || 0,
      imageUrl: article.imageUrl,
    })),
    stockResults,
  };

  log.info(
    { kTypeNumber, totalFromTecDoc, stockResults: stockResults.length },
    'TecDoc search done'
  );

  return NextResponse.json(response, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}