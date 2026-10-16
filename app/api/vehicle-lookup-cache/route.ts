// POST /api/vehicle-lookup-cache — видаляє рядки VehicleLookupCache старші за 30 днів.
// Захищено LINKED_SET_CACHE_TOKEN. Викликається GitHub Actions cron
// (перший понеділок місяця, 01:15 UTC).

import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const BATCH = 1000;

function tokenMatches(provided: string, expected: string): boolean {
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  const token = new URL(req.url).searchParams.get('token') ?? req.headers.get('x-cron-token');
  const expected = process.env.LINKED_SET_CACHE_TOKEN;

  if (!expected || !token || !tokenMatches(token, expected)) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }

  const cutoff = new Date(Date.now() - TTL_MS);
  let deleted = 0;

  try {
    for (;;) {
      const rows = await prisma.vehicleLookupCache.findMany({
        where: { createdAt: { lt: cutoff } },
        select: { id: true },
        take: BATCH,
      });
      if (rows.length === 0) break;

      const result = await prisma.vehicleLookupCache.deleteMany({
        where: { id: { in: rows.map((row) => row.id) } },
      });
      deleted += result.count;
      if (rows.length < BATCH) break;
    }
  } catch (error) {
    logger.error({ err: error }, 'VehicleLookupCache purge failed');
    return NextResponse.json({ ok: false, error: 'Purge failed' }, { status: 500 });
  }

  logger.info({ deleted, cutoff: cutoff.toISOString() }, 'VehicleLookupCache purge');

  return NextResponse.json(
    { ok: true, deleted, olderThan: cutoff.toISOString() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
