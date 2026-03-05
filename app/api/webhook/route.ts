import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import Stripe from "stripe";
import { PaymentStatus } from "@prisma/client";

export const runtime = "nodejs"; // важливо для сирого тіла

export async function POST(req: Request) {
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
    return new NextResponse(`Webhook Error: ${err.message}`, { status: 400 });
  }

  try {
    const paymentIntent = event.data.object as Stripe.PaymentIntent;
    const orderId = Number(paymentIntent.metadata?.orderId);

    if (!orderId) {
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

        break;
      }
      case "payment_intent.payment_failed": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.FAILED },
        });

        break;
      }
      case "payment_intent.requires_action": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.REQUIRES_ACTION },
        });

        break;
      }

      case "payment_intent.canceled": {
        await prisma.order.update({
          where: { id: orderId },
          data: { paymentStatus: PaymentStatus.CANCELED },
        });

        break;
      }
    }
    return NextResponse.json({ received: true });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Webhook handling error" },
      { status: 500 },
    );
  }
}
