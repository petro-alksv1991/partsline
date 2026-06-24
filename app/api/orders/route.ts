// app/api/orders/route.ts
import { NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { isPickupDelivery, parseDeliveryType } from "@/utils/cart/delivery.utils";
import { getServerSession } from "next-auth";
import { z } from "zod";
import { authOptions } from "./../../../lib/auth";
import { prisma } from "@/lib/prisma";
import logger from "@/lib/logger";

const customerBaseSchema = z.object({
  name: z.string().min(1, "Saisissez un nom"),
  phone: z
    .string()
    .min(1, "Saisissez votre numéro de téléphone")
    .regex(/^[0-9+]+$/, "Le numéro de téléphone ne peut contenir que des chiffres et le symbole +"),
  email: z.string().optional(),
});

const customerHomeSchema = customerBaseSchema.extend({
  country: z.string().min(1, "Précisez le pays"),
  city: z.string().min(1, "Précisez la ville"),
  street: z.string().min(1, "Précisez la rue"),
  house: z.coerce
    .string()
    .min(1, "Entrez le numéro de la maison")
    .regex(/^\d+$/, "Le numéro de la maison doit être composé de chiffres"),
  zip: z.coerce
    .string()
    .min(1, "Saisissez votre code postal")
    .regex(/^\d+$/, "Le code postal doit être composé de chiffres"),
});

const EMPTY_PICKUP_ADDRESS = {
  country: "",
  city: "",
  street: "",
  house: "0",
  zip: "",
} as const;

// безпечне округлення до 2 знаків (під Decimal(10,2))
function toMoneyString(n: number): string {
  return (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
}

// helper: Decimal -> number
const toNum = (d: any) =>
  typeof d === "number"
    ? d
    : typeof d === "string"
      ? parseFloat(d)
      : parseFloat(d?.toString?.() ?? "0");

// Нормалізація одного замовлення: прибираємо BigInt/Decimal
function normalizeOrder(o: any) {
  return {
    id: o.id,
    createdAt: o.createdAt,
    status: o.status,
    customerName: o.customerName,
    customerEmail: o.customerEmail,
    customerPhone: o.customerPhone,
    customerCountry: o.customerCountry,
    customerCity: o.customerCity,
    customerStreet: o.customerStreet,
    customerHouse: o.customerHouse,
    customerZip: o.customerZip,
    deliveryType: o.deliveryType,
    totalNet: toNum(o.totalNet),
    totalGross: toNum(o.totalGross),
    paymentStatus: o.paymentStatus,

    items: (o.items ?? []).map((it: any) => ({
      id: it.id,
      orderId: it.orderId,
      productId: it.productId == null ? null : it.productId,
      title: it.title,
      price: toNum(it.price),
      qty: it.qty,
      image: it.image ?? null,
    })),
  };
}

export async function POST(req: Request) {
  const log = logger.child({ handler: 'POST /api/orders' });
  
  try {
    const body = await req.json();
    const deliveryType = parseDeliveryType(body?.deliveryType);
    const deliveryPrice = isPickupDelivery(deliveryType)
      ? 0
      : Number(process.env.NEXT_PUBLIC_DELIVERY_PRICE || 0);

    const session = await getServerSession(authOptions);
    const userId: string = session?.user?.id || null;

    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [];

    const customerSchema = isPickupDelivery(deliveryType)
      ? customerBaseSchema
      : customerHomeSchema;
    const parsed = customerSchema.safeParse(body?.customer ?? {});

    log.info({
      params: {
        userId,
        customerEmail: body?.customer?.email,
        itemCount: rawItems.length,
      },
    }, 'Create order');
   
    if (!parsed.success) {
      const error = parsed.error.issues[0]?.message ?? "Données invalides";
      log.error({ error, params: { customerEmail: body?.customer?.email } }, 'Validation failed');
      return NextResponse.json({ error }, { status: 400 });
    }

    const customer = parsed.data;
    const customerEmail = (customer.email ?? "").trim() || null;
    const address = isPickupDelivery(deliveryType)
      ? EMPTY_PICKUP_ADDRESS
      : (() => {
            const homeCustomer = customer as z.infer<typeof customerHomeSchema>;
            return {
              country: homeCustomer.country,
              city: homeCustomer.city,
              street: homeCustomer.street,
              house: homeCustomer.house,
              zip: homeCustomer.zip,
            };
          })();

    if (!rawItems.length) {
      log.error({ error: 'Empty cart', params: { userId } }, 'Validation failed');
      return NextResponse.json(
        { error: "Le panier est vide." },
        { status: 400 },
      );
    }

    const parsedItems = rawItems.map((it: any) => {
      const priceNum =
        typeof it.price === "number" ? it.price : Number(it.price);
      const qty = Math.max(1, Number(it.qty || 1));

      let productIdParsed: number | null = null;
      if (it.productId != null && it.productId !== "") {
        const parsed = Number(it.productId);
        if (Number.isInteger(parsed) && parsed > 0) {
          productIdParsed = parsed;
        }
      }

      return {
        productId: productIdParsed,
        title: String(it.title ?? ""),
        priceNum,
        qty,
        image: it.image ?? null,
      };
    });

    // збираємо унікальні productId для перевірки FK
    const pidList = Array.from(
      new Set(
        parsedItems
          .map((it) => it.productId)
          .filter((id): id is number => id !== null),
      ),
    );

    let existingPidSet = new Set<number>();
    if (pidList.length > 0) {
      const existing = await prisma.product.findMany({
        where: { id: { in: pidList } },
        select: { id: true },
      });
      existingPidSet = new Set(existing.map((p) => p.id));
    }

    // формуємо фінальний список позицій, у яких productId підставляємо лише якщо такий продукт існує
    const safeItems = parsedItems.map((it) => ({
      ...it,
      includeProductId: it.productId !== null && existingPidSet.has(it.productId),
    }));

    // підрахунки number, у БД — як рядки для Decimal(10,2)
    const subtotal = safeItems.reduce((n, it) => n + it.priceNum * it.qty, 0);
    const totalGross = toMoneyString(subtotal + deliveryPrice);
    const totalNet = toMoneyString(subtotal);

    const order = await prisma.order.create({
      data: {
        status: OrderStatus.PENDING,
        customerName: String(customer.name),
        customerEmail: customerEmail,
        userId: userId ?? undefined,
        customerPhone: customer.phone ?? null,
        totalNet,
        totalGross,
        deliveryPrice,
        deliveryType,
        customerCountry: address.country,
        customerCity: address.city,
        customerStreet: address.street,
        customerHouse: Number(address.house),
        customerZip: address.zip,
        items: {
          create: safeItems.map((it) => ({
            ...(it.includeProductId
              ? { productId: it.productId as any }
              : {}),
            title: it.title,
            price: toMoneyString(it.priceNum) as any,
            qty: it.qty,
            image: it.image ?? undefined,
          })),
        },
      },
      include: { items: true },
    });

    log.info({ result: { orderId: order.id, status: order.status, totalGross } }, 'Order created');

    return NextResponse.json(
      {
        id: order.id,
        status: order.status,
        totals: {
          subtotal: toNum(order.totalNet),
          total: toNum(order.totalGross),
          currency: "EUR",
        },
      },
      { status: 201 },
    );
  } catch (err: any) {
    log.error({ error: err?.message }, 'Create order failed');
    return NextResponse.json(
      { error: err?.message ?? "Impossible de créer la commande" },
      { status: 500 },
    );
  }
}

// для адмінки: отримати замовлення з пагінацією
export async function GET(req: Request) {
  const log = logger.child({ handler: 'GET /api/orders' });
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const take = Math.min(200, Math.max(1, parseInt(searchParams.get("take") ?? "50", 10)));
    const skip = (page - 1) * take;

    log.info({ params: { page, take } }, 'List orders');

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        include: { items: true },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip,
        take,
      }),
      prisma.order.count(),
    ]);

    log.info({ result: { total, returned: orders.length, page } }, 'Orders fetched');

    return NextResponse.json({
      orders: orders.map(normalizeOrder),
      total,
      page,
      take,
      hasMore: skip + orders.length < total,
    });
  } catch (e: any) {
    log.error({ error: e?.message }, 'List orders failed');
    return NextResponse.json(
      { error: e?.message ?? "Échec du chargement de la commande" },
      { status: 500 },
    );
  }
}
