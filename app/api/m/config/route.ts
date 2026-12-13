import { prisma } from '@/lib/prisma';
import { fail, ok, errorMessage } from '@/lib/mobile/http';

export const dynamic = 'force-dynamic';

/** Налаштування, потрібні додатку під час старту. */
export async function GET() {
  try {
    const contact = await prisma.contactInfo.findFirst();
    return ok({
      contact: contact
        ? { title: contact.title, subtitle: contact.subtitle, phone: contact.phone, email: contact.email }
        : null,
      stripePublishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? null,
      deliveryPrice: Number(process.env.NEXT_PUBLIC_DELIVERY_PRICE ?? 0) || 0,
      currency: 'EUR',
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
