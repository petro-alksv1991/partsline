import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getMobileUser } from '@/lib/mobile/auth';
import { errorMessage, fail, ok } from '@/lib/mobile/http';
import { checkOrderAccessToken, orderDTO, ORDER_INCLUDE } from '@/lib/mobile/orders';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Одне замовлення: власнику (за токеном користувача) або гостю з токеном замовлення (?token=). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail('Commande introuvable', 404);
  try {
    const [user, order] = await Promise.all([
      getMobileUser(req),
      prisma.order.findUnique({ where: { id }, include: ORDER_INCLUDE }),
    ]);
    if (!order) return fail('Commande introuvable', 404);
    const owner =
      (user && (order.userId === user.id || order.customerEmail?.toLowerCase() === user.email.toLowerCase())) ||
      checkOrderAccessToken(id, req.nextUrl.searchParams.get('token') ?? req.headers.get('x-order-token'));
    if (!owner) return fail('Commande introuvable', 404);
    return ok({ order: orderDTO(order) });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
