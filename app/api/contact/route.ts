// app/api/contact/route.ts
import { prisma } from '@/lib/prisma';
import { NextResponse } from 'next/server';
import logger from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET() {
  const log = logger.child({ handler: 'GET /api/contact' });
  log.info({}, 'Get contact info');
  try {
    let row = await prisma.contactInfo.findFirst();
    if (!row) {
      log.info({ result: { found: false } }, 'Contact info not found, returning defaults');
      const response = NextResponse.json(
        { title: '', subtitle: '', phone: '', email: '', updatedAt: null },
        { status: 200 }
      );
      response.headers.set("Cache-Control", "no-store");
      return response;
    }

    log.info({ result: { found: true } }, 'Contact info fetched');
    return NextResponse.json(
      {
        title: row.title,
        subtitle: row.subtitle,
        phone: row.phone,
        email: row.email,
        updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
      },
      { status: 200 }
    );
  } catch (e: any) {
    log.error({ error: e?.message ?? 'Server error' }, 'Get contact info failed');
    return NextResponse.json({ error: e?.message ?? 'Server error' }, { status: 500 });
  }
}
