"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { createProduct } from "./product.action";
import { Status, StatusAction } from "@/utils/status-action.utils";

export async function createProductForModal(
  urls: string[],
  longDescription: string,
  formData: FormData,
) {
  const result = await createProduct(urls, longDescription, formData);

  if (result?.status === Status.ERROR) {
    return result;
  }

  revalidatePath("/admin/products");
  revalidatePath("/products");

  const title = String(formData.get("title") ?? "").trim();
  const code = String(formData.get("code") ?? "").trim() || null;

  const product = await prisma.product.findFirst({
    where: { title },
    orderBy: { id: "desc" },
    select: { id: true, title: true, code: true, price: true, quantityStore: true },
  });

  if (!product) {
    return StatusAction.success("Товар створено");
  }

  return StatusAction.success("Товар створено", {
    id: product.id,
    title: product.title,
    code: product.code,
    price: product.price.toString(),
    quantityStore: product.quantityStore,
  });
}
