// app/api/products/search/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export async function GET(req: Request) {
  const log = logger.child({ handler: 'GET /api/products/search' });
  const { searchParams } = new URL(req.url);
  const qRaw = searchParams.get('q') ?? '';
  const q = qRaw.trim();

  log.info({ params: { q } }, 'Search products');

  if (!q) return NextResponse.json([]);

  const idFilter =
    /^\d+$/.test(q) ? [{ id: Number(q) }] : [];
  const crossNorm = q.toUpperCase().replace(/[^A-Z0-9]/g, '');

  try {
    const products = await prisma.product.findMany({
      where: {
        OR: [
          ...idFilter,
          { title:     { contains: q, mode: 'insensitive' } },
          { code:      { contains: q, mode: 'insensitive' } },
          { crossCodes: { some: {
            OR: [
              { crossCode: { contains: q, mode: 'insensitive' } },
              ...(crossNorm ? [{ normalized: { contains: crossNorm } }] : []),
            ],
          } } },
          { sku:       { contains: q, mode: 'insensitive' } },
        ],
      },
      orderBy: [{ title: 'asc' }],
      take: 50,
    });

    log.info({ result: { count: products.length, q } }, 'Products search done');
    return NextResponse.json(products);
  } catch (e: any) {
    log.error({ error: e?.message, params: { q } }, 'Products search failed');
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
