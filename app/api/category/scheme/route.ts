import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';
import { markerCodeNorms } from '@/lib/cross-codes';
import { normalizeCarName, schemeCarNameKey } from '@/lib/scheme-car-match';

export const dynamic = 'force-dynamic';

const CAR_NAME_MAX = 300;

export async function GET(req: NextRequest) {
  const log = logger.child({ handler: 'GET /api/category/scheme' });
  const sp = req.nextUrl.searchParams;
  const slug = sp.get('slug')?.trim() ?? '';
  const sub = sp.get('sub')?.trim() ?? '';
  const carName = sp.get('carName')?.trim() ?? '';

  if (!slug) {
    return NextResponse.json({ ok: false, error: 'slug requis' }, { status: 400 });
  }
  if (!carName || carName.length > CAR_NAME_MAX) {
    return NextResponse.json({ ok: true, schemes: [] });
  }

  log.info({ params: { slug, sub } }, 'Get category scheme');

  try {
    const category = sub
      ? await prisma.category.findFirst({
          where: { slug: sub, parent: { slug } },
          select: { id: true },
        })
      : await prisma.category.findFirst({
          where: { slug, parentId: null },
          select: { id: true },
        });

    if (!category) {
      return NextResponse.json({ ok: true, schemes: [] });
    }

    const rows = await prisma.scheme.findMany({
      where: { categoryId: category.id },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        imageUrl: true,
        schemeCar: { select: { brand: true, model: true } },
        markers: {
          orderBy: { number: 'asc' },
          select: {
            number: true,
            labelX: true,
            labelY: true,
            pointX: true,
            pointY: true,
            side: true,
            crossCodes: {
              orderBy: { id: 'asc' },
              select: { crossCode: true, codeNorm: true },
            },
          },
        },
      },
    });

    const key = normalizeCarName(carName);
    const schemes = rows
      .filter((row) => schemeCarNameKey(row.schemeCar.brand, row.schemeCar.model) === key)
      .map((row) => ({
        id: row.id,
        imageUrl: row.imageUrl,
        markers: row.markers.map((marker) => ({
          number: marker.number,
          labelX: marker.labelX,
          labelY: marker.labelY,
          pointX: marker.pointX,
          pointY: marker.pointY,
          side: marker.side,
          crossCodes: marker.crossCodes.map((code) => code.crossCode.trim()).filter(Boolean),
          codeNorms: markerCodeNorms(marker.crossCodes.map((code) => code.crossCode)),
        })),
      }));

    log.info({ result: { categoryId: category.id, count: schemes.length } }, 'Category scheme fetched');
    return NextResponse.json({ ok: true, schemes });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : 'Server error';
    log.error({ error: message, params: { slug, sub } }, 'Get category scheme failed');
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
