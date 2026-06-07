"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { createProduct } from "./product.action";
import { Status, StatusAction } from "@/utils/common/status-action.utils";
import logger from "@/lib/logger";

export async function createProductForModal(
  urls: string[],
  longDescription: string,
  formData: FormData,
) {
  const log = logger.child({ action: 'createProductForModal' });
  const title = String(formData.get("title") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim() || null;

  log.info({ params: { title, code, imageCount: urls.length } }, 'Create product for modal');

  const result = await createProduct(urls, longDescription, formData);

  if (result?.status === Status.ERROR || result?.status === Status.UNAUTHORIZED) {
    log.error({ error: result?.message, params: { title } }, 'Create product for modal failed');
    return result;
  }

  revalidatePath("/admin/products");
  revalidatePath("/products");

  const product = await prisma.product.findFirst({
    where: { title },
    orderBy: { id: "desc" },
    select: { id: true, title: true, code: true, price: true, quantityStore: true },
  });

  if (!product) {
    log.info({ result: { title, found: false } }, 'Product created (not found after creation)');
    return StatusAction.success("Товар створено");
  }

  log.info({ result: { productId: product.id, title: product.title } }, 'Product created for modal');
  return StatusAction.success("Товар створено", {
    id: product.id,
    title: product.title,
    code: product.code,
    price: product.price.toString(),
    quantityStore: product.quantityStore,
  });
}
