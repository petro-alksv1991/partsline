// app/api/orders/route.ts
import { NextResponse } from "next/server";
import { OrderStatus } from "@prisma/client";
import { getServerSession } from "next-auth";
import { authOptions } from "./../../../lib/auth";
import { prisma } from "@/lib/prisma";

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
  try {
    const body = await req.json();

    const session = await getServerSession(authOptions);
    const userId: string = session?.user?.id || null;

    const customerEmail = (body?.customer?.email ?? "").trim() || null;

    const customer = body?.customer ?? {};

    const rawItems: any[] = Array.isArray(body?.items) ? body.items : [];

    if (!customer?.name) {
      return NextResponse.json({ error: "Saisissez un nom" }, { status: 400 });
    }

    if (!customer?.phone) {
      return NextResponse.json(
        { error: "Saisissez votre numéro de téléphone" },
        { status: 400 },
      );
    }

    if (!customer?.country) {
      return NextResponse.json({ error: "Précisez le pays" }, { status: 400 });
    }

    if (!customer?.city) {
      return NextResponse.json({ error: "Précisez la ville" }, { status: 400 });
    }

    if (!customer?.street) {
      return NextResponse.json({ error: "Précisez la rue" }, { status: 400 });
    }

    if (!customer?.house) {
      return NextResponse.json(
        { error: "Entrez le numéro de la maison" },
        { status: 400 },
      );
    }

    if (!customer?.zip) {
      return NextResponse.json(
        { error: "Saisissez votre code postal" },
        { status: 400 },
      );
    }

    if (!rawItems.length) {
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

    const created = await prisma.$transaction(async (tx) => {
      for (const it of safeItems) {
        if (it.includeProductId) {
          await tx.product.updateMany({
            where: { id: it.productId },
            data: {
              reserved: {
                set: it.qty,
              },
            },
          });
        }
      }

      const order = await tx.order.create({
        data: {
          status: OrderStatus.PENDING,
          customerName: String(customer.name),
          customerEmail: customerEmail,
          userId: userId ?? undefined,
          customerPhone: customer.phone ?? null,
          totalNet: toMoneyString(subtotal) as any,
          totalGross: toMoneyString(subtotal) as any,
          customerCountry: customer.country,
          customerCity: customer.city,
          customerStreet: customer.street,
          customerHouse: customer.house,
          customerZip: customer.zip,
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

      return order;
    });
    return NextResponse.json(
      {
        id: created.id,
        status: created.status,
        totals: {
          subtotal: toNum(created.totalNet),
          total: toNum(created.totalGross),
          currency: "EUR",
        },
      },
      { status: 201 },
    );
  } catch (err: any) {
    console.error("Create order error:", err);
    return NextResponse.json(
      { error: err?.message ?? "Impossible de créer la commande" },
      { status: 500 },
    );
  }
}

// для адмінки: отримати замовлення з пагінацією
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
    const take = Math.min(200, Math.max(1, parseInt(searchParams.get("take") ?? "50", 10)));
    const skip = (page - 1) * take;

    const [orders, total] = await Promise.all([
      prisma.order.findMany({
        include: { items: true },
        orderBy: [{ status: "asc" }, { createdAt: "desc" }],
        skip,
        take,
      }),
      prisma.order.count(),
    ]);

    return NextResponse.json({
      orders: orders.map(normalizeOrder),
      total,
      page,
      take,
      hasMore: skip + orders.length < total,
    });
  } catch (e: any) {
    console.error("Orders GET error:", e);
    return NextResponse.json(
      { error: e?.message ?? "Échec du chargement de la commande" },
      { status: 500 },
    );
  }
}
