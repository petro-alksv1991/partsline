import type { NextRequest } from 'next/server';
import { z } from 'zod';
import { DeliveryType, OrderStatus, PaymentMethod } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { PriceUtils } from '@/utils/common/price.utils';
import { getMobileUser, roleOf } from '@/lib/mobile/auth';
import { discountPercent, errorMessage, fail, ok, readJson } from '@/lib/mobile/http';
import { orderAccessToken, toMoneyString } from '@/lib/mobile/orders';

export const runtime = 'nodejs';

// Ті самі правила, що в app/api/orders/route.ts.
const customerBaseSchema = z.object({
  name: z.string().trim().min(1, 'Saisissez un nom'),
  phone: z
    .string()
    .trim()
    .min(1, 'Saisissez votre numéro de téléphone')
    .regex(/^[0-9+]+$/, 'Le numéro de téléphone ne peut contenir que des chiffres et le symbole +'),
  email: z.string().trim().optional(),
});
const customerHomeSchema = customerBaseSchema.extend({
  country: z.string().trim().min(1, 'Précisez le pays'),
  city: z.string().trim().min(1, 'Précisez la ville'),
  street: z.string().trim().min(1, 'Précisez la rue'),
  house: z.coerce.string().trim().min(1, 'Entrez le numéro de la maison').regex(/^\d+$/, 'Le numéro de la maison doit être composé de chiffres'),
  zip: z.coerce.string().trim().min(1, 'Saisissez votre code postal').regex(/^\d+$/, 'Le code postal doit être composé de chiffres'),
});
const itemSchema = z.object({
  productId: z.coerce.number().int().positive(),
  qty: z.coerce.number().int().min(1).max(999),
});

type Body = {
  deliveryType?: string;
  paymentMethod?: string;
  items?: unknown[];
  customer?: Record<string, unknown>;
};

/**
 * Нове замовлення з додатку. На відміну від сайту, ціни беремо з бази
 * (з урахуванням знижки USER_PRO), а не з тіла запиту.
 */
export async function POST(req: NextRequest) {
  const body = (await readJson<Body>(req)) ?? {};
  const deliveryType = body.deliveryType === 'PICKUP' ? DeliveryType.PICKUP : DeliveryType.HOME;
  const paymentMethod = body.paymentMethod === 'COD' ? PaymentMethod.COD : PaymentMethod.CARD;

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) return fail('Le panier est vide.');
  const items: { productId: number; qty: number }[] = [];
  for (const raw of rawItems) {
    const parsed = itemSchema.safeParse(raw);
    if (!parsed.success) return fail('Article invalide dans le panier.');
    const existing = items.find((i) => i.productId === parsed.data.productId);
    if (existing) existing.qty += parsed.data.qty;
    else items.push(parsed.data);
  }

  const customerParsed = (deliveryType === DeliveryType.PICKUP ? customerBaseSchema : customerHomeSchema).safeParse(
    body.customer ?? {},
  );
  if (!customerParsed.success) return fail(customerParsed.error.issues[0]?.message ?? 'Données invalides');
  const customer = customerParsed.data as z.infer<typeof customerHomeSchema>;

  try {
    const [user, pct, products] = await Promise.all([
      getMobileUser(req),
      discountPercent(),
      prisma.product.findMany({
        where: { id: { in: items.map((i) => i.productId) } },
        select: { id: true, title: true, price: true, isActive: true, images: { select: { url: true }, take: 1, orderBy: { position: 'asc' } } },
      }),
    ]);
    const role = roleOf(user);
    const byId = new Map(products.map((p) => [p.id, p]));

    const lines = [];
    for (const item of items) {
      const product = byId.get(item.productId);
      if (!product || !product.isActive) {
        return fail(`Un article n'est plus disponible. Mettez à jour votre panier.`, 409, { productId: item.productId });
      }
      lines.push({
        productId: product.id,
        title: product.title,
        price: PriceUtils.getPrice(product.price, pct, role),
        qty: item.qty,
        image: product.images[0]?.url ?? null,
      });
    }

    const deliveryPrice = deliveryType === DeliveryType.PICKUP ? 0 : Number(process.env.NEXT_PUBLIC_DELIVERY_PRICE || 0) || 0;
    const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
    const isPickup = deliveryType === DeliveryType.PICKUP;

    const order = await prisma.order.create({
      data: {
        status: OrderStatus.PENDING,
        paymentMethod,
        customerName: customer.name,
        customerEmail: customer.email?.trim() || user?.email || null,
        customerPhone: customer.phone,
        userId: user?.id ?? null,
        totalNet: toMoneyString(subtotal),
        totalGross: toMoneyString(subtotal + deliveryPrice),
        deliveryPrice: toMoneyString(deliveryPrice),
        deliveryType,
        customerCountry: isPickup ? '' : customer.country,
        customerCity: isPickup ? '' : customer.city,
        customerStreet: isPickup ? '' : customer.street,
        customerHouse: isPickup ? 0 : Number(customer.house),
        customerZip: isPickup ? '' : customer.zip,
        items: {
          create: lines.map((l) => ({
            productId: l.productId,
            title: l.title,
            price: toMoneyString(l.price),
            qty: l.qty,
            image: l.image,
          })),
        },
      },
    });

    return ok(
      {
        id: order.id,
        accessToken: orderAccessToken(order.id),
        status: order.status,
        paymentMethod: order.paymentMethod,
        totals: {
          subtotal: Number(toMoneyString(subtotal)),
          delivery: deliveryPrice,
          total: Number(toMoneyString(subtotal + deliveryPrice)),
          currency: 'EUR',
        },
        items: lines,
      },
      { status: 201 },
    );
  } catch (e) {
    return fail(errorMessage(e, 'Impossible de créer la commande'), 500);
  }
}
