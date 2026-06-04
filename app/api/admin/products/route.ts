import { normalizePartCode } from '@/lib/normalize';
import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import logger from '@/lib/logger';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q')?.trim() ?? '';
  if (!q || q.length < 2) {
    return NextResponse.json([]);
  }
  try {
    const products = await prisma.product.findMany({
      where: { title: { contains: q, mode: 'insensitive' } },
      select: { id: true, title: true, slug: true },
      take: 15,
      orderBy: { title: 'asc' },
    });
    return NextResponse.json(
      products.map((p) => ({ ...p, id: Number(p.id) })),
    );
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const log = logger.child({ handler: 'POST /api/admin/products' });
  const body = await req.json();
  const productData: any = body;

  log.info({ params: { title: productData?.title, categoryId: productData?.categoryId } }, 'Create product (admin)');

  try {
    await prisma.product.create({
      data: productData,
    });
    log.info({ result: { ok: true, title: productData?.title } }, 'Product created (admin)');
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    log.error({ error: e?.message, params: { title: productData?.title } }, 'Create product failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
