'use server';

import { slugForProduct } from "@/utils/common/slug.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import * as z from "zod";
import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/common/handle-error.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";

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

function normalizePartCode(input: string): string {
  if (!input) return '';
  return input
    .split(':')
    .pop()!
    .trim()
    .toUpperCase()
    .replace(/[,;|]/g, ' ')
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9\-_.]/g, '');
}

export async function buildProductSearchWhere(query: string) {
  const qTrim = query?.trim() ?? '';
  if (!qTrim) return {};

  const qNorm = normalizePartCode(qTrim);
  const qCrossSearch = qTrim.replace(/\s+/g, '').toUpperCase();

  let crossIds: number[] = [];
  if (qCrossSearch) {
    const rows = await prisma.$queryRaw<{ id: number }[]>`
      SELECT id FROM "Product"
      WHERE upper(regexp_replace(COALESCE("crossCode", ''), '[[:space:]]+', '', 'g'))
        LIKE ${`%${qCrossSearch}%`}
    `;
    crossIds = rows.map((r) => r.id);
  }

  return {
    OR: [
      { title: { contains: qTrim, mode: 'insensitive' as const } },
      { code: { contains: qNorm, mode: 'insensitive' as const } },
      ...(crossIds.length > 0 ? [{ id: { in: crossIds } }] : []),
    ],
  };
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
    include: { category: { include: { parent: true } }, images: true },
  });

  if (!product) {
    return product;
  }

  const safeProduct = { ...product, price: product.price.toNumber() };
  return safeProduct;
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

  const quantityStoreParse = getQuantity(quantityStore);
  const quantityStockParse = getQuantity(quantityStock);

  try {
    await prisma.product.create({
      data: {
        title,
        sku,
        price: toMoneyString(priceNum) as any,
        quantityStock: quantityStockParse,
        quantityStore: quantityStoreParse,
        code,
        crossCode,
        description,
        longDescription,
        categoryId,
        slug,
        images: {
          createMany: {
            data: urlsConvert,
          },
        },
      },
    });
    log.info({ result: { title, slug, categoryId } }, 'Product created');
    return StatusAction.success('Товар успішно створено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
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
  const slugInput = String(formData.get("slug") ?? "").trim();
  const priceNum = Number(priceRaw);

  log.info({ params: { productId: product.id, title, categoryId, price: priceNum } }, 'Update product');

  const validate = schema.safeParse({ title, categoryId, price: priceNum });

  if (!validate.success) {
    const error = validate?.error?.issues[0]?.message;
    log.error({ error, params: { productId: product.id, title } }, 'Validation failed');
    return StatusAction.error(error);
  }

  const slug =
    (slugInput ? slugForProduct(slugInput) : slugForProduct(title)) ||
    product.slug;

  const sku = skuInput || product.sku || `SKU-${product.id}`;
  const urlsConvert = urls ? urls.map((item) => ({ url: item })) : [];

  const quantityStoreParse = getQuantity(quantityStore);
  const quantityStockParse = getQuantity(quantityStock);

  try {
    await prisma.product.update({
      where: { id: product.id },
      data: {
        title,
        sku,
        price: toMoneyString(priceNum) as any,
        quantityStock: quantityStockParse,
        quantityStore: quantityStoreParse,
        code,
        crossCode,
        description,
        longDescription,
        categoryId,
        slug,
        images: {
          deleteMany: {},
          createMany: {
            data: urlsConvert,
          },
        },
      },
    });
    log.info({ result: { productId: product.id, title, slug } }, 'Product updated');
    return StatusAction.success('Товар успішно оновлено');
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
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
