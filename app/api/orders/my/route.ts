import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getServerSession } from 'next-auth';
import { authOptions } from './../../../../lib/auth';

export const runtime = 'nodejs';

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!(session?.user as any)?.id && !session?.user?.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rawId = (session.user as any).id;
  const userId = rawId != null && !Number.isNaN(Number(rawId)) ? Number(rawId) : null;
  const email = session.user?.email?.trim() ?? null;

  const ors: any[] = [];
  if (userId != null) ors.push({ userId });
  if (email) {
    ors.push({ customerEmail: { equals: email, mode: 'insensitive' } });
    // Фолбек на випадок пробілів/варіацій у БД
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
              slug: true, // якщо захочеш лінкнути на сторінку товару
              title: true,
            },
          },
        },
      },
    },
  });

  // Безпечна серіалізація чисел/Decimal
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
      // ↓ додаємо опис та, за бажання, slug
      productDescription: it.product?.description ?? null,
      productSlug: it.product?.slug ?? null,
    })),
  }));

  return NextResponse.json({ orders: data }, { status: 200 });
}