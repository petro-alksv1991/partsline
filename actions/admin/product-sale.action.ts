"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { HandleError } from "@/utils/common/handle-error.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { PAGE_SIZE } from "@/utils/app-constants";
import type { ProductSalesData } from "@/types/product-sale.type";

export async function getProductSales(page: number): Promise<ProductSalesData> {
  const log = logger.child({ action: "getProductSales" });
  log.info({ params: { page } }, "Fetch product sales");

  const [sales, total] = await Promise.all([
    prisma.productSale.findMany({
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (page - 1) * PAGE_SIZE,
    }),
    prisma.productSale.count(),
  ]);

  log.info({ result: { total, page } }, "Product sales fetched");

  return {
    sales,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
    pageSize: PAGE_SIZE,
  };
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
