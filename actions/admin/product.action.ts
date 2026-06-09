'use server';

import { slugForProduct } from "@/utils/common/slug.utils";
import { StatusAction } from "@/utils/common/status-action.utils";
import * as z from "zod";
import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/common/handle-error.utils";
import logger from "@/lib/logger";
import { guardAdminMutation, isAdminUnauthorized } from "@/lib/auth";
import * as XLSX from "xlsx";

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

export async function linkProductImages(
  items: { code: string; url: string }[],
) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'linkProductImages' });

  if (!items.length) return StatusAction.error('Немає зображень для імпорту');

  const codes = [...new Set(items.map((i) => i.code.toUpperCase()))];

  const products = await prisma.product.findMany({
    where: { code: { in: codes } },
    select: { id: true, code: true },
  });

  const codeToId = new Map(products.map((p) => [p.code!.toUpperCase(), p.id]));

  const toInsert: { productId: number; url: string }[] = [];
  const notFound: string[] = [];

  for (const item of items) {
    const upper = item.code.toUpperCase();
    const productId = codeToId.get(upper);
    if (productId) {
      toInsert.push({ productId, url: item.url });
    } else if (!notFound.includes(upper)) {
      notFound.push(upper);
    }
  }

  if (toInsert.length) {
    await prisma.productImage.createMany({ data: toInsert });
  }

  log.info(
    { inserted: toInsert.length, notFound: notFound.length },
    'Product images linked',
  );

  const parts: string[] = [`Прив'язано зображень: ${toInsert.length}`];
  if (notFound.length) {
    parts.push(`Не знайдено кодів (${notFound.length}): ${notFound.slice(0, 5).join(', ')}${notFound.length > 5 ? '…' : ''}`);
  }

  return StatusAction.success(parts.join('. '));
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

interface XlsxRow {
  article?: unknown;
  producer?: unknown;
  'cross-article'?: unknown;
  'cross-producer'?: unknown;
  [key: string]: unknown;
}

const IMPORT_BATCH_SIZE = 500;

export async function importProductsFromXlsx(formData: FormData) {
  const auth = await guardAdminMutation();
  if (isAdminUnauthorized(auth)) return auth;

  const log = logger.child({ action: 'importProductsFromXlsx' });

  const file = formData.get('file') as File | null;
  if (!file) return StatusAction.error('Файл не вибрано');

  const shaferCategory = await prisma.category.upsert({
    where: { slug: 'shafer' },
    update: {},
    create: { name: 'Shafer', slug: 'shafer', showOnHome: false},
  });

  let rows: XlsxRow[];
  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json<XlsxRow>(sheet, { defval: '' });
  } catch {
    return StatusAction.error('Не вдалося прочитати файл. Перевірте формат xlsx.');
  }

  if (!rows.length) return StatusAction.error('Файл порожній або не містить даних');

  log.info({ rowCount: rows.length }, 'Starting xlsx import');

  // Load existing codes from DB to skip duplicates on re-import
  const existingRows = await prisma.product.findMany({ select: { code: true } });
  const existingCodes = new Set(existingRows.map((r) => r.code).filter(Boolean) as string[]);

  // --- Pass 1: group rows by article code, accumulate all crossCodes per article ---
  type GroupEntry = { article: string; producer: string; crossCodes: string[] };
  const grouped = new Map<string, GroupEntry>();
  let skippedEmpty = 0;

  for (const row of rows) {
    const article = String(row['article'] ?? row['Артикул'] ?? '').trim();
    const producer = String(row['producer'] ?? row['Виробник'] ?? '').trim();
    const crossArticle = String(row['cross-article'] ?? row['Крос-артикул'] ?? '').trim();
    const crossProducer = String(row['cross-producer'] ?? row['Крос-виробник'] ?? '').trim();

    if (!article) { skippedEmpty++; continue; }

    const code = article.toUpperCase().replace(/[^A-Z0-9\-_.]/g, '');
    if (!code) { skippedEmpty++; continue; }

    if (!grouped.has(code)) {
      grouped.set(code, { article, producer, crossCodes: [] });
    }

    const crossCode = crossProducer && crossArticle
      ? `${crossProducer}:${crossArticle}`
      : crossArticle || null;

    if (crossCode) {
      const entry = grouped.get(code)!;
      if (!entry.crossCodes.includes(crossCode)) {
        entry.crossCodes.push(crossCode);
      }
    }
  }

  // --- Pass 2: build insert records, skip codes already in DB ---
  const batchBase = Date.now();
  const records: {
    title: string;
    slug: string;
    sku: string;
    code: string | null;
    crossCode: string | null;
    price: any;
    categoryId: number;
    quantityStock: number;
    quantityStore: number;
  }[] = [];

  let skippedDuplicate = 0;
  const seenSlugs = new Set<string>();
  let idx = 0;

  for (const [code, { article, producer, crossCodes }] of grouped) {
    if (existingCodes.has(code)) {
      skippedDuplicate++;
      continue;
    }

    const title = producer ? `${article} - ${producer}` : article;
    const baseSlug = slugForProduct(title) || 'product';
    let slug = `${baseSlug}-${batchBase}-${idx}`;
    if (seenSlugs.has(slug)) slug = `${slug}-${Math.random().toString(36).slice(2, 7)}`;
    seenSlugs.add(slug);

    records.push({
      title,
      slug,
      sku: `SKU-${batchBase}-${idx}`,
      code,
      crossCode: crossCodes.length > 0 ? crossCodes.join(', ') : null,
      price: '0.00',
      categoryId: shaferCategory.id,
      quantityStock: 0,
      quantityStore: 0,
    });
    idx++;
  }

  // --- Pass 3: batch insert ---
  let created = 0;

  for (let offset = 0; offset < records.length; offset += IMPORT_BATCH_SIZE) {
    const batch = records.slice(offset, offset + IMPORT_BATCH_SIZE);
    const result = await prisma.product.createMany({ data: batch, skipDuplicates: true });
    created += result.count;
  }

  const totalSkipped = skippedEmpty + skippedDuplicate;
  log.info({ created, skippedEmpty, skippedDuplicate, uniqueArticles: grouped.size }, 'Xlsx import finished');

  return StatusAction.success(
    `Імпорт завершено: створено ${created}, пропущено ${totalSkipped} (порожніх рядків: ${skippedEmpty}, дублікатів: ${skippedDuplicate}).`
  );
}
