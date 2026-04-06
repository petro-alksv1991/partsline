import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import logger from '@/lib/logger';

// Simple normalizer for part codes (VIN/refs): keep only A–Z and 0–9, uppercase
function normalizePartCode(input?: string | null): string {
  if (!input) return '';
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export async function GET(req: NextRequest) {
  const log = logger.child({ handler: 'GET /api/products' });
  const { searchParams } = new URL(req.url);

  const idParam   = searchParams.get('id');
  const slugParam = searchParams.get('slug');
  const qRaw      = (searchParams.get('q') || '').trim();

  const qNorm = normalizePartCode(qRaw);

  const take = Math.min(parseInt(searchParams.get('take') || '24', 10) || 24, 100);
  const page = Math.max(parseInt(searchParams.get('page') || '1', 10) || 1, 1);
  const skip = (page - 1) * take;

  log.info({ params: { id: idParam, slug: slugParam, q: qRaw, page, take } }, 'Get products');

  try {
    // --- Single product (for cart modal) ---
    if (idParam || slugParam) {
      const where = idParam
        ? { id: Number(idParam) }
        : { slug: slugParam as string };

      const item = await prisma.product.findFirst({
        where,
        include: {
          images: true,
          category: true,
        },
      });

      if (!item) {
        log.error({ error: 'Not found', params: { id: idParam, slug: slugParam } }, 'Product not found');
        return NextResponse.json({ error: 'Not found' }, { status: 404 });
      }
      log.info({ result: { productId: item.id } }, 'Product fetched');
      return NextResponse.json({ item });
    }

    // --- List/search (fallback) ---
    const where =
      qRaw || qNorm
        ? {
            OR: [
              { title: { contains: qRaw, mode: 'insensitive' as const } },
              { sku: { contains: qNorm, mode: 'insensitive' as const } },
            ],
          }
        : {};

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        include: {
          images: true,
          category: true,
        },
        skip,
        take,
      }),
      prisma.product.count({ where }),
    ]);

    log.info({ result: { total, returned: items.length, page } }, 'Products fetched');
    return NextResponse.json({ items, total, page, take });
  } catch (err: any) {
    log.error({ error: err?.message, params: { q: qRaw, page, take } }, 'Get products failed');
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
