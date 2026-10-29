"use server";

import { prisma } from "@/lib/prisma";
import { buildProductSearchWhere } from "@/lib/product-search";
import { revalidatePath } from "next/cache";
import { HandleError } from "@/utils/common/handle-error.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import { PriceUtils } from "@/utils/common/price.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { PAGE_SIZE } from "@/utils/app-constants";
import type { ProductSalesData, ProductSaleWithItems } from "@/types/product-sale.type";
import {
  productSaleSchema,
  type ProductSaleFormValues,
} from "@/validators/product-sale.schema";

export async function getProductSales(page: number): Promise<ProductSalesData> {
  const log = logger.child({ action: "getProductSales" });
  log.info({ params: { page } }, "Fetch product sales");

  const [sales, total] = await Promise.all([
    prisma.productSale.findMany({
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
      include: {
        items: {
          orderBy: { id: "asc" },
          select: {
            id: true,
            title: true,
            price: true,
            quantity: true,
            image: true,
          },
        },
      },
    }),
    prisma.productSale.count(),
  ]);

  log.info({ result: { total, page } }, "Product sales fetched");

  const normalized = PriceUtils.transformDecimal(sales);

  return {
    sales: normalized.map((sale) => ({
      ...sale,
      totalAmount: +sale.items
        .reduce((sum, item) => sum + item.price * item.quantity, 0)
        .toFixed(2),
    })),
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  };
}

export async function getProductSaleById(id: number): Promise<ProductSaleWithItems | null> {
  const log = logger.child({ action: "getProductSaleById" });
  log.info({ params: { id } }, "Fetch product sale by id");

  const sale = await prisma.productSale.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" } },
    },
  });

  log.info({ result: { id, found: !!sale } }, "Product sale fetched");

  return sale ? PriceUtils.transformDecimal(sale) : null;
}

export async function searchProductsForSale(query: string) {
  const log = logger.child({ action: "searchProductsForSale" });
  log.info({ params: { query } }, "Search products for sale");

  const where = await buildProductSearchWhere(query ?? "");

  const products = await prisma.product.findMany({
    where,
    select: {
      id: true,
      title: true,
      quantityStore: true,
      price: true,
      images: { take: 1, select: { url: true } },
    },
    orderBy: { title: "asc" },
    take: 100,
  });

  log.info({ result: { count: products.length } }, "Products found");

  return PriceUtils.transformDecimal(
    products.map((p) => ({
      id: p.id,
      title: p.title,
      quantityStore: p.quantityStore,
      price: p.price,
      image: p.images[0]?.url ?? null,
    })),
  );
}

export async function createProductSale(data: ProductSaleFormValues) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: "createProductSale" });
  log.info({ params: { itemsCount: data.items.length } }, "Create product sale");

  try {
    const parsed = productSaleSchema.safeParse(data);
    if (!parsed.success) {
      log.error({ error: parsed.error.flatten() }, "Validation failed");
      return StatusAction.error("Невірні дані форми");
    }

    await prisma.$transaction(async (tx) => {
      await tx.productSale.create({
        data: {
          items: {
            create: parsed.data.items.map((item) => ({
              productId: item.productId ?? null,
              title: item.title,
              price: item.price,
              quantity: item.quantity,
              quantityStore: item.quantityStore,
              image: item.image ?? null,
            })),
          },
        },
      });

      for (const item of parsed.data.items) {
        if (!item.productId) continue;
        await tx.product.update({
          where: { id: item.productId },
          data: { quantityStore: { decrement: item.quantity } },
        });
      }
    });

    log.info({ result: { itemsCount: parsed.data.items.length } }, "Product sale created");

    revalidatePath("/admin/sales");
    return StatusAction.success("Продаж успішно створено");
  } catch (error) {
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message }, "Create product sale failed");
    return StatusAction.error(message);
  }
}

export async function updateProductSale(id: number, data: ProductSaleFormValues) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: "updateProductSale" });
  log.info({ params: { id, itemsCount: data.items.length } }, "Update product sale");

  try {
    const parsed = productSaleSchema.safeParse(data);
    if (!parsed.success) {
      log.error({ error: parsed.error.flatten(), params: { id } }, "Validation failed");
      return StatusAction.error("Невірні дані форми");
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.productSale.findUnique({ where: { id } });
      if (!existing) throw new Error("NOT_FOUND");

      const oldItems = await tx.productSaleItem.findMany({
        where: { productSaleId: id },
        select: { productId: true, quantity: true },
      });

      for (const item of oldItems) {
        if (!item.productId) continue;
        await tx.product.update({
          where: { id: item.productId },
          data: { quantityStore: { increment: item.quantity } },
        });
      }

      await tx.productSaleItem.deleteMany({ where: { productSaleId: id } });
      await tx.productSale.update({
        where: { id },
        data: {
          items: {
            create: parsed.data.items.map((item) => ({
              productId: item.productId ?? null,
              title: item.title,
              price: item.price,
              quantity: item.quantity,
              quantityStore: item.quantityStore,
              image: item.image ?? null,
            })),
          },
        },
      });

      for (const item of parsed.data.items) {
        if (!item.productId) continue;
        await tx.product.update({
          where: { id: item.productId },
          data: { quantityStore: { decrement: item.quantity } },
        });
      }
    });

    log.info({ result: { id, itemsCount: parsed.data.items.length } }, "Product sale updated");

    revalidatePath("/admin/sales");
    return StatusAction.success("Продаж успішно оновлено");
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      log.error({ error: "Not found", params: { id } }, "Product sale not found");
      return StatusAction.error("Продаж не знайдено");
    }
    const message = HandleError.handlePrismaError(error).message;
    log.error({ error: message, params: { id } }, "Update product sale failed");
    return StatusAction.error(message);
  }
}

export async function deleteProductSaleById(id: number) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: "deleteProductSaleById" });
  log.info({ params: { id } }, "Delete product sale by id");

  try {
    await prisma.productSale.delete({ where: { id } });
    log.info({ result: { id } }, "Product sale deleted");
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, "Delete product sale failed");
    return StatusAction.error(message);
  }

  revalidatePath("/admin/sales");
  return StatusAction.success("Продаж видалено");
}
