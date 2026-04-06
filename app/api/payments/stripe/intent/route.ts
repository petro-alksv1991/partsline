import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import logger from "@/lib/logger";

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/payments/stripe/intent' });
  try {
    const { orderId } = await req.json();
    log.info({ params: { orderId } }, 'Create payment intent');

    const order = await prisma.order.findUnique({
      where: { id: Number(orderId) },
      select: {
        id: true,
        totalGross: true,
        customerEmail: true,
        paymentIntentId: true,
      },
    });
    if (!order) {
      log.error({ error: 'Order not found', params: { orderId } }, 'Payment intent failed');
      return NextResponse.json(
        { error: "Commande introuvable" },
        { status: 404 },
      );
    }

    const amount = Math.round(Number(order.totalGross) * 100);
    const currency = "EUR";

    let intent = order.paymentIntentId
      ? await stripe.paymentIntents.retrieve(order.paymentIntentId)
      : await stripe.paymentIntents.create({
          amount,
          currency,
          metadata: { orderId: String(order.id) },
          automatic_payment_methods: { enabled: true },
        });

    if (!order.paymentIntentId) {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentIntentId: intent.id, paymentStatus: "PENDING" },
      });
    }

    log.info({ result: { orderId: order.id, intentId: intent.id, amount } }, 'Payment intent ready');
    return NextResponse.json({ clientSecret: intent.client_secret });
  } catch (e: any) {
    log.error({ error: e?.message || 'Server error' }, 'Payment intent creation failed');
    return NextResponse.json(
      { error: e?.message || "Server error" },
      { status: 500 },
    );
  }
}
