import { slugForProduct } from "@/utils/slug.utils";
import { StatusAction } from "@/utils/status-action.utils";
import * as z from "zod";
import { prisma } from "@/lib/prisma";
import { HandleError } from "@/utils/handle-error.utils";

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
  const title = String(formData.get("title")) || null;
  const priceRaw = String(formData.get("price") ?? "").replace(",", ".");
  const quantityStock = Number(formData.get("quantityStock") ?? 0);
  const quantityStore = Number(formData.get("quantityStore") ?? 0);
  const code = String(formData.get("code") ?? "").trim() || null;
  const crossCode = String(formData.get("crossCode") ?? "").trim() || null;
  const description = String(formData.get("description") ?? "").trim() || null;
  const categoryId = Number(formData.get("categoryId") ?? 0);

  // SKU у схемі необов'язковий — беремо з форми або генеруємо
  const skuInput = String(formData.get("sku") ?? "").trim();
  const sku = skuInput || code || `SKU-${Date.now()}`;

  const rawSlug = String(formData.get("slug") ?? "").trim() || title;
  const slug = slugForProduct(rawSlug);
  const priceNum = Number(priceRaw);

  const urlsConvert = urls ? urls.map((item) => ({ url: item })) : [];

  const validate = schema.safeParse({
    title,
    categoryId,
    price: priceNum,
  });

  if (!validate.success) {
    return StatusAction.error(validate?.error?.issues[0]?.message);
  }

  const quantityStoreParse = getQuantity(quantityStore);
  const quantityStockParse = getQuantity(quantityStock);

  try {
    await prisma.product.create({
      data: {
        title,
        sku, // опційно
        price: toMoneyString(priceNum) as any, // Decimal(10,2)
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
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }
}

export async function updateProduct(
  product,
  urls: string[],
  longDescription: string,
  formData: FormData,
) {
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

  const validate = schema.safeParse({
    title,
    categoryId,
    price: priceNum,
  });

  if (!validate.success) {
    return StatusAction.error(validate?.error?.issues[0]?.message);
  }

  // якщо slug не задано — згенеруємо з назви; інакше — почистимо
  const slug =
    (slugInput ? slugForProduct(slugInput) : slugForProduct(title)) ||
    product.slug;

  // sku опційний: якщо порожній — залишимо існуючий або створимо дефолт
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
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }
}

export async function removeProduct(id: number) {
  try {
    await prisma.product.delete({ where: { id } });
  } catch (e) {
    const message = HandleError.handlePrismaError(e).message;
    return StatusAction.error(message);
  }
}
