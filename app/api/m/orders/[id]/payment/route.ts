import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { stripe } from '@/lib/stripe';
import { getMobileUser } from '../../../_lib/auth';
import { errorMessage, fail, ok, readJson } from '../../../_lib/http';
import { checkOrderAccessToken } from '../../../_lib/orders';

export const runtime = 'nodejs';

/**
 * PaymentIntent для Stripe PaymentSheet. Так само, як /api/payments/stripe/intent
 * (сума totalGross, EUR, metadata.orderId — статус оновлює наявний вебхук /api/webhook),
 * але лише для власника замовлення.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return fail('Commande introuvable', 404);
  const body = (await readJson<{ token?: string }>(req)) ?? {};
  try {
    const [user, order] = await Promise.all([
      getMobileUser(req),
      prisma.order.findUnique({
        where: { id },
        select: { id: true, userId: true, totalGross: true, customerEmail: true, paymentIntentId: true, paymentStatus: true },
      }),
    ]);
    if (!order) return fail('Commande introuvable', 404);
    const owner = (user && order.userId === user.id) || checkOrderAccessToken(id, body.token);
    if (!owner) return fail('Commande introuvable', 404);
    if (order.paymentStatus === 'PAID') return fail('Commande déjà payée', 409);

    const amount = Math.round(Number(order.totalGross) * 100);
    let intent = order.paymentIntentId ? await stripe.paymentIntents.retrieve(order.paymentIntentId) : null;
    if (!intent || intent.status === 'canceled') {
      intent = await stripe.paymentIntents.create({
        amount,
        currency: 'eur',
        metadata: { orderId: String(order.id), source: 'mobile' },
        automatic_payment_methods: { enabled: true },
        ...(order.customerEmail ? { receipt_email: order.customerEmail } : {}),
      });
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentIntentId: intent.id, paymentStatus: 'PENDING' },
      });
    }
    return ok({
      clientSecret: intent.client_secret,
      amount,
      currency: 'EUR',
      publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null,
    });
  } catch (e) {
    return fail(errorMessage(e, 'Paiement indisponible'), 500);
  }
}
