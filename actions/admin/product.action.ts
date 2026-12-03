'use server';

import { slugForProduct } from "@/utils/common/slug.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import * as z from "zod";
import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/common/handle-error.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import { planCrossCodeUpdate, serializeCrossCodes, toCrossCodeRecords } from "@/lib/cross-codes";
import { parseProductAttributes, ProductAttributeError, writeProductAttributes } from "@/lib/product-attributes";
import { parseProductSide } from "@/lib/product-sides";

const schema = z.object({
  title: z.string({ message: "Поле обовязкове назва" }).trim(),
  price: z
    .number({ message: "Поле ціна обовязкове" })
    .positive({ message: "Некоректна ціна" }),
  categoryId: z
    .number({ message: "Оберіть категорію" })
    .positive({ message: "Оберіть категорію" }),
});

function toMoneyString(n: number): string {
  return (Math.round((n + Number.EPSILON) * 100) / 100).toFixed(2);
}

function getQuantity(quantity: number) {
  return Number.isFinite(quantity) ? Math.max(0, Math.trunc(quantity)) : 0;
}



export async function getCategoriesForProduct() {
  return await prisma.category.findMany({
    where: { parentId: null },
    orderBy: [{ sort: "asc" }, { name: "asc" }],
    include: {
      children: true,
    },
  });
}

export async function getProductById(id: number) {
  const product = await prisma.product.findUnique({
    where: { id },
    include: {
      category: { include: { parent: true } },
      images: true,
      crossCodes: { orderBy: { id: "asc" } },
      attributeAssignments: {
        orderBy: [{ sort: "asc" }, { id: "asc" }],
        select: {
          attributeId: true,
          visible: true,
          selections: { select: { termId: true } },
        },
      },
    },
  });

  if (!product) {
    return product;
  }

  const { crossCodes, attributeAssignments, ...rest } = product;
  return {
    ...rest,
    price: product.price.toNumber(),
    crossCode: serializeCrossCodes(crossCodes),
    attributes: attributeAssignments.map((assignment) => ({
      attributeId: assignment.attributeId,
      visible: assignment.visible,
      termIds: assignment.selections.map((selection) => selection.termId),
    })),
  };
}

export async function createProduct(
  urls: string[],
  longDescription: string,
  formData: FormData,
) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'createProduct' });
  const title = String(formData.get("title")) || null;
  const priceRaw = String(formData.get("price") ?? "").replace(",", ".");
  const quantityStock = Number(formData.get("quantityStock") ?? 0);
  const quantityStore = Number(formData.get("quantityStore") ?? 0);
  const code = String(formData.get("code") ?? "").trim() || null;
  const crossCode = String(formData.get("crossCode") ?? "").trim() || null;
  const description = String(formData.get("description") ?? "").trim() || null;
  const categoryId = Number(formData.get("categoryId") ?? 0);
  const skuInput = String(formData.get("sku") ?? "").trim();
  const parsedSide = parseProductSide(formData.get("side"));
  const sku = skuInput || code || `SKU-${Date.now()}`;
  const rawSlug = String(formData.get("slug") ?? "").trim() || title;
  const slug = slugForProduct(rawSlug);
  const priceNum = Number(priceRaw);
  const urlsConvert = urls ? urls.map((item) => ({ url: item })) : [];

  log.info({ params: { title, categoryId, price: priceNum, code, sku, imageCount: urlsConvert.length } }, 'Create product');

  const validate = schema.safeParse({ title, categoryId, price: priceNum });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { title, categoryId } }, 'Validation failed');
    return StatusAction.error(error);
  }

  if (!parsedSide) {
    log.error({ params: { title, categoryId } }, 'Invalid product side');
    return StatusAction.error("Некоректна сторона");
  }

  const parsedAttributes = parseProductAttributes(formData.get("attributes"));
  if (parsedAttributes.ok === false) {
    log.error({ error: parsedAttributes.error, params: { title, categoryId } }, 'Invalid product attributes');
    return StatusAction.error(parsedAttributes.error);
  }

  const quantityStoreParse = getQuantity(quantityStore);
  const quantityStockParse = getQuantity(quantityStock);

  try {
    await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          title,
          sku,
          price: toMoneyString(priceNum) as any,
          quantityStock: quantityStockParse,
          quantityStore: quantityStoreParse,
          code,
          description,
          longDescription,
          categoryId,
          slug,
          side: parsedSide.side,
          images: {
            createMany: {
              data: urlsConvert,
            },
          },
          crossCodes: { create: toCrossCodeRecords(crossCode) },
        },
        select: { id: true },
      });
      await writeProductAttributes(tx, created.id, parsedAttributes.value ?? []);
    });
    log.info({ result: { title, slug, categoryId } }, 'Product created');
    return StatusAction.success('Товар успішно створено');
  } catch (e) {
    const message = e instanceof ProductAttributeError ? e.message : HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { title, categoryId } }, 'Create product failed');
    return StatusAction.error(message);
  }
}

export async function updateProduct(
  product,
  urls: string[],
  longDescription: string,
  formData: FormData,
) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'updateProduct' });
  const title = String(formData.get("title")) || null;
  const priceRaw = String(formData.get("price") ?? "").replace(",", ".");
  const quantityStock = Number(formData.get("quantityStock") ?? 0);
  const quantityStore = Number(formData.get("quantityStore") ?? 0);
  const code = String(formData.get("code") ?? "").trim() || null;
  const crossCode = String(formData.get("crossCode") ?? "").trim() || null;
  const description = String(formData.get("description") ?? "").trim() || null;
  const categoryId = Number(formData.get("categoryId") ?? 0);
  const skuInput = String(formData.get("sku") ?? "").trim();
  const parsedSide = parseProductSide(formData.get("side"));
  const slugInput = String(formData.get("slug") ?? "").trim();
  const priceNum = Number(priceRaw);

  log.info({ params: { productId: product.id, title, categoryId, price: priceNum } }, 'Update product');

  const validate = schema.safeParse({ title, categoryId, price: priceNum });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { productId: product.id, title } }, 'Validation failed');
    return StatusAction.error(error);
  }

  if (!parsedSide) {
    log.error({ params: { productId: product.id, title } }, 'Invalid product side');
    return StatusAction.error("Некоректна сторона");
  }

  const parsedAttributes = parseProductAttributes(formData.get("attributes"));
  if (parsedAttributes.ok === false) {
    log.error({ error: parsedAttributes.error, params: { productId: product.id, title } }, 'Invalid product attributes');
    return StatusAction.error(parsedAttributes.error);
  }

  const slug =
    (slugInput ? slugForProduct(slugInput) : slugForProduct(title)) ||
    product.slug;

  const sku = skuInput || product.sku || `SKU-${product.id}`;
  const urlsConvert = urls ? urls.map((item) => ({ url: item })) : [];

  const quantityStoreParse = getQuantity(quantityStore);
  const quantityStockParse = getQuantity(quantityStock);

  try {
    const existingCrossCodes = await prisma.productCrossCode.findMany({
      where: { productId: product.id },
      select: { id: true, crossCode: true },
    });
    const crossCodePlan = planCrossCodeUpdate(existingCrossCodes, crossCode);

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: product.id },
        data: {
          title,
          sku,
          price: toMoneyString(priceNum) as any,
          quantityStock: quantityStockParse,
          quantityStore: quantityStoreParse,
          code,
          description,
          longDescription,
          categoryId,
          slug,
          side: parsedSide.side,
          images: {
            deleteMany: {},
            createMany: {
              data: urlsConvert,
            },
          },
          crossCodes: {
            deleteMany: { id: { in: crossCodePlan.deleteIds } },
            update: crossCodePlan.update.map(({ id, data }) => ({ where: { id }, data })),
            create: crossCodePlan.create,
          },
        },
      });
      if (parsedAttributes.value !== null) {
        await writeProductAttributes(tx, product.id, parsedAttributes.value);
      }
    });
    log.info({ result: { productId: product.id, title, slug } }, 'Product updated');
    return StatusAction.success('Товар успішно оновлено');
  } catch (e) {
    const message = e instanceof ProductAttributeError ? e.message : HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { productId: product.id, title } }, 'Update product failed');
    return StatusAction.error(message);
  }
}

export async function removeProduct(id: number) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'removeProduct' });
  log.info({ params: { id } }, 'Remove product');
  try {
    await prisma.product.delete({ where: { id } });
    log.info({ result: { id } }, 'Product removed');
    return StatusAction.success('Товар успішно видалено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    log.error({ error: message, params: { id } }, 'Remove product failed');
    return StatusAction.error(message);
  }
}
