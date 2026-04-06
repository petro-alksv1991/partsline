// app/api/account/me/route.ts
import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../../lib/auth';
import { prisma } from '@/lib/prisma';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

export async function GET() {
  const log = logger.child({ handler: 'GET /api/account/me' });
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      log.error({ error: 'Unauthorized' }, 'Auth failed');
      return NextResponse.json({ ok: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
    }

    log.info({ params: { email: session.user.email } }, 'Get account info');

    const user = await prisma.user.findFirst({
      where: { email: { equals: session.user.email, mode: 'insensitive' } },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        companyName: true,
        vatNumber: true,
        addresses: {
          take: 1,
          orderBy: { updatedAt: 'desc' },
          select: { city: true, zip: true, country: true },
        },
      },
    });

    log.info({ result: { userId: user?.id, found: !!user } }, 'Account info fetched');
    return NextResponse.json(
      {
        ok: true,
        user: {
          id: user?.id ?? null,
          email: user?.email ?? null,
          firstName: user?.firstName ?? null,
          lastName: user?.lastName ?? null,
          phone: user?.phone ?? null,
          companyName: user?.companyName ?? null,
          vatNumber: user?.vatNumber ?? null,
        },
        address: user?.addresses?.[0] ?? null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e: any) {
    log.error({ error: e?.message || 'Server error' }, 'Get account info failed');
    return NextResponse.json({ ok: false, error: e?.message || 'Server error' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
