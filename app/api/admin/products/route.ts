import { normalizePartCode } from '@/lib/normalize';
import { prisma } from '@/lib/prisma';
import { NextRequest, NextResponse } from 'next/server';
import logger from '@/lib/logger';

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
