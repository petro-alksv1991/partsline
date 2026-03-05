import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";

export async function POST(req: Request) {
  try {
    const { orderId } = await req.json();

    const order = await prisma.order.findUnique({
      where: { id: Number(orderId) },
      select: {
        id: true,
        totalGross: true,
        customerEmail: true,
        paymentIntentId: true,
      },
    });
    if (!order)
      return NextResponse.json(
        { error: "Commande introuvable" },
        { status: 404 },
      );

    // Суму беремо тільки з БД (безпеки заради)
    const amount = Math.round(Number(order.totalGross) * 100);

    const currency = "EUR"; // зміни на потрібну валюту, що підтримує твій Stripe акаунт
    let intent = order.paymentIntentId
      ? await stripe.paymentIntents.retrieve(order.paymentIntentId)
      : await stripe.paymentIntents.create({
          amount,
          currency,
          metadata: { orderId: String(order.id) },
          automatic_payment_methods: { enabled: true }, // Payment Element
        });


    if (!order.paymentIntentId) {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentIntentId: intent.id, paymentStatus: "PENDING" },
      });
    }

    return NextResponse.json({ clientSecret: intent.client_secret });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Server error" },
      { status: 500 },
    );
  }
}
