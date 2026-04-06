import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../../lib/auth';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

export async function GET() {
  const log = logger.child({ handler: 'GET /api/orders/my' });
  try {
    const session = await getServerSession(authOptions);
    if (!(session?.user as any)?.id && !session?.user?.email) {
      log.error({ error: 'Unauthorized' }, 'Auth failed');
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rawId = (session.user as any).id;
    const userId = rawId != null && !Number.isNaN(Number(rawId)) ? Number(rawId) : null;
    const email = session.user?.email?.trim() ?? null;

    log.info({ params: { userId, email } }, 'Get my orders');

    const ors: any[] = [];
    if (userId != null) ors.push({ userId });
    if (email) {
      ors.push({ customerEmail: { equals: email, mode: 'insensitive' } });
      ors.push({ customerEmail: { contains: email, mode: 'insensitive' } });
    }
    const where: any = ors.length ? { OR: ors } : {};

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          include: {
            product: {
              select: {
                description: true,
                slug: true,
                title: true,
              },
            },
          },
        },
      },
    });

    const data = orders.map((o) => ({
      id: o.id,
      createdAt: o.createdAt.toISOString(),
      status: o.status,
      totalGross: o.totalGross.toString(),
      items: o.items.map((it) => ({
        id: it.id,
        title: it.title,
        qty: it.qty,
        price: it.price.toString(),
        image: it.image ?? null,
        productDescription: it.product?.description ?? null,
        productSlug: it.product?.slug ?? null,
      })),
    }));

    log.info({ result: { count: data.length } }, 'My orders fetched');
    return NextResponse.json({ orders: data }, { status: 200 });
  } catch (e: any) {
    log.error({ error: e?.message }, 'Get my orders failed');
    return NextResponse.json({ error: e?.message || 'Server error' }, { status: 500 });
  }
}
