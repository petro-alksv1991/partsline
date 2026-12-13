import { createHmac, timingSafeEqual } from 'node:crypto';
import { PriceUtils } from '@/utils/common/price.utils';

export const ORDER_INCLUDE = {
  items: { include: { product: { select: { slug: true, description: true } } } },
} as const;

type OrderRow = {
  id: number;
  createdAt: Date;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  deliveryType: string;
  deliveryPrice: unknown;
  totalNet: unknown;
  totalGross: unknown;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  customerCountry: string;
  customerCity: string;
  customerStreet: string;
  customerHouse: number;
  customerZip: string;
  items: {
    id: number;
    title: string;
    qty: number;
    price: unknown;
    image: string | null;
    productId: number | null;
    product: { slug: string; description: string | null } | null;
  }[];
};

export function orderDTO(o: OrderRow) {
  const n = PriceUtils.convertDecimalToNumber;
  return {
    id: o.id,
    createdAt: o.createdAt.toISOString(),
    status: o.status,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    deliveryType: o.deliveryType,
    deliveryPrice: n(o.deliveryPrice),
    totalNet: n(o.totalNet),
    totalGross: n(o.totalGross),
    customer: {
      name: o.customerName,
      phone: o.customerPhone,
      email: o.customerEmail,
      country: o.customerCountry,
      city: o.customerCity,
      street: o.customerStreet,
      house: o.customerHouse,
      zip: o.customerZip,
    },
    items: o.items.map((it) => ({
      id: it.id,
      title: it.title,
      qty: it.qty,
      price: n(it.price),
      image: it.image,
      productId: it.productId,
      productSlug: it.product?.slug ?? null,
      productDescription: it.product?.description ?? null,
    })),
  };
}

// Токен замовлення для гостя: лише той, хто створив замовлення, може його оплатити й переглянути.
function secret() {
  return process.env.NEXTAUTH_SECRET || 'partsline-mobile';
}

export function orderAccessToken(orderId: number): string {
  return createHmac('sha256', secret()).update(`mobile-order:${orderId}`).digest('base64url');
}

export function checkOrderAccessToken(orderId: number, token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = Buffer.from(orderAccessToken(orderId));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function toMoneyString(n: number): string {
  return (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
}
