import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok, unauthorized } from '@/lib/mobile/http';
import { orderDTO, ORDER_INCLUDE } from '@/lib/mobile/orders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Мої замовлення: як /api/orders/my (за userId або e-mail клієнта). */
export async function GET(req: NextRequest) {
  const user = await getMobileUser(req);
  if (!user) return unauthorized();
  try {
    const orders = await prisma.order.findMany({
      where: {
        OR: [
          { userId: user.id },
          { customerEmail: { equals: user.email, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      include: ORDER_INCLUDE,
    });
    return ok({ orders: orders.map(orderDTO) });
  } catch (e) {
    return fail(errorMessage(e, 'Impossible de charger vos commandes.'), 500);
  }
}
