import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

function extractQuery(raw: string) {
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
  } catch (e: any) {
    log.error({ error: e?.message, params: { q } }, 'Plate search failed');
    return NextResponse.json({ ok: false, error: e?.message }, { status: 500 });
  }
}
