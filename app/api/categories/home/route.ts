// app/api/categories/home/route.ts
import { NextResponse } from 'next/server';
import { toPlain } from '@/lib/json';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET() {
  const log = logger.child({ handler: 'GET /api/categories/home' });
  log.info({}, 'Get home categories');
  try {
    const roots = await prisma.category.findMany({
      where: { showOnHome: true, parentId: null },
      include: { children: { orderBy: [{ sort: 'asc' }, { name: 'asc' }] } },
      orderBy: [{ sort: 'asc' }, { name: 'asc' }],
    });

    log.info({ result: { count: roots.length } }, 'Home categories fetched');
    return NextResponse.json(toPlain(roots));
  } catch (e: any) {
    log.error({ error: e?.message }, 'Get home categories failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
