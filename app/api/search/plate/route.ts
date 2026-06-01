/**
 * GET  /api/search?q=<plate|slug|title>
 *   Local Prisma full-text product search (existing behaviour).
 *
 * POST /api/search
 *   Full TecDoc flow: FR plate → VIS → kTypeNumber → TecDoc articles → stock merge.
 *
 * Request body (POST):
 * {
 *   plate: string;                 // e.g. "AB-123-CD"
 *   assemblyGroupNodeId?: number;  // optional TecDoc category filter
 *   page?: number;
 *   perPage?: number;
 * }
 */

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { resolvePlate, VISError } from '@/lib/vis';
import { getArticlesByVehicle, TecDocError } from '@/lib/tecdoc';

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

interface TecDocSearchResult {
  ok: true;
  kTypeNumber: number;
  vehicle: { carName: string; mfrName: string };
  totalFromTecDoc: number;
  results: Array<{
    dataSupplierId: number;
    articleNumber: string;
    mfrId: number;
    mfrName: string;
    genericArticleDescription: string;
    genericArticleId: number;
    legacyArticleId: number;
    imageUrl?: string;
    inStock: boolean;
    stockQty?: number;
  }>;
}

// ─── GET — local product search (unchanged) ───────────────────────────────────

export async function GET(req: Request) {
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
}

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
      articleCountry: 'FR',
      lang: 'fr',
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

  // 4. Prisma: cross-filter against local stock
  const articleNumbers = tecDocArticles.map((a) => a.articleNumber);
  let stockMap = new Map<string, number>();

  if (articleNumbers.length > 0) {
    try {
      const stockItems = await prisma.product.findMany({
        where: {
          sku: { in: articleNumbers },
          OR: [
            { quantityStore: { gt: 0 } },
            { quantityStock: { gt: 0 } },
          ],
          isActive: true,
        },
        select: { sku: true, quantityStore: true, quantityStock: true },
      });
      // Map SKU to total available quantity (store + stock)
      stockMap = new Map(
        stockItems
          .filter((s) => s.sku !== null)
          .map((s) => [s.sku!, s.quantityStore + s.quantityStock])
      );
      log.info({ inStockCount: stockMap.size }, 'Stock lookup done');
    } catch (err) {
      // Non-fatal: degrade gracefully — return TecDoc results without stock data
      log.error({ error: err }, 'Prisma stock lookup error (non-fatal)');
    }
  }

  // 5. Merge and respond
  const response: TecDocSearchResult = {
    ok: true,
    kTypeNumber,
    vehicle: { carName, mfrName },
    totalFromTecDoc,
    results: tecDocArticles.map((article) => {
      const stockQty = stockMap.get(article.articleNumber);
      return {
        ...article,
        inStock: stockQty !== undefined && stockQty > 0,
        ...(stockQty !== undefined && { stockQty }),
      };
    }),
  };

  log.info(
    { kTypeNumber, total: totalFromTecDoc, inStock: stockMap.size },
    'TecDoc search done'
  );

  return NextResponse.json(response, {
    status: 200,
    headers: { 'Cache-Control': 'no-store' },
  });
}