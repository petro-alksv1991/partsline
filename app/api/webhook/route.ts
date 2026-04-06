import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import Stripe from "stripe";
import { PaymentStatus } from "@prisma/client";
import logger from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/webhook' });
  const signature = req.headers.get("stripe-signature")!;
  const payload = await req.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      payload,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err: any) {
    log.error({ error: err.message }, 'Stripe webhook signature verification failed');
    return new NextResponse(`Webhook Error: ${err.message}`, { status: 400 });
  }

  log.info({ params: { eventType: event.type, eventId: event.id } }, 'Stripe webhook received');

  try {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    const orderId = Number(paymentIntent.metadata?.orderId);

    if (!orderId) {
      log.error({ error: 'Order ID not found in metadata', params: { eventType: event.type } }, 'Webhook missing orderId');
      return NextResponse.json(
        { error: "Order ID not found in metadata" },
        { status: 400 },
      );
    }

    switch (event.type) {
      case "payment_intent.succeeded": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.PAID },
        });
        log.info({ result: { orderId, paymentStatus: PaymentStatus.PAID } }, 'Payment succeeded');
        break;
      }
      case "payment_intent.payment_failed": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.FAILED },
        });
        log.info({ result: { orderId, paymentStatus: PaymentStatus.FAILED } }, 'Payment failed');
        break;
      }
      case "payment_intent.requires_action": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.REQUIRES_ACTION },
        });
        log.info({ result: { orderId, paymentStatus: PaymentStatus.REQUIRES_ACTION } }, 'Payment requires action');
        break;
      }
      case "payment_intent.canceled": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.CANCELED },
        });
        log.info({ result: { orderId, paymentStatus: PaymentStatus.CANCELED } }, 'Payment canceled');
        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch (e: any) {
    log.error({ error: e?.message || 'Webhook handling error', params: { eventType: event.type } }, 'Webhook processing failed');
    return NextResponse.json(
      { error: e?.message || "Webhook handling error" },
      { status: 500 },
    );
  }
}
