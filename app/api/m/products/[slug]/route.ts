import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { PriceUtils } from '@/utils/common/price.utils';
import { extractProductBrand, normalizeCrossCodes, parseDescriptionRows } from '@/utils/pages/product.helper';
import { serializeCrossCodes } from '@/lib/cross-codes';
import { getMobileUser, roleOf } from '@/lib/mobile/auth';
import { discountPercent, errorMessage, fail, ok } from '@/lib/mobile/http';
import { mobileLocale, translationWhere, trName } from '@/lib/mobile/i18n';

export const dynamic = 'force-dynamic';

const SIMILAR_LIMIT = 5;

const similarSelect = {
  id: true,
  slug: true,
  title: true,
  sku: true,
  code: true,
  price: true,
  images: { select: { url: true }, take: 1, orderBy: { position: 'asc' as const } },
} as const;

/** Сторінка товару: як app/product/[slug]/page.tsx (ціна за роллю, OE-референції, схожі товари). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const translations = translationWhere(mobileLocale(req));
  try {
    const [user, pct, product] = await Promise.all([
      getMobileUser(req),
      discountPercent(),
      prisma.product.findUnique({
        where: { slug },
        include: {
          images: { orderBy: { position: 'asc' } },
          category: { include: { translations, parent: { include: { translations } } } },
          crossCodes: { orderBy: { id: 'asc' } },
        },
      }),
    ]);
    if (!product) return fail('Produit introuvable', 404);

    const role = roleOf(user);
    const price = PriceUtils.getPrice(product.price, pct, role);
    const brand = extractProductBrand(product.title);
    const crossCode = serializeCrossCodes(product.crossCodes);

    // Схожі товари: як findSimilarProducts на сайті — далі за списком категорії, «привиди» в кінці.
    const listingOrder = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];
    const activeInCategory = { categoryId: product.categoryId, isActive: true, id: { not: product.id } };
    const afterCurrent = {
      OR: [
        { createdAt: { lt: product.createdAt } },
        { createdAt: product.createdAt, id: { lt: product.id } },
      ],
    };
    const realFilter = { price: { gt: 0 }, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] };
    const phantomFilter = { OR: [{ price: { equals: 0 } }, { quantityStock: 0, quantityStore: 0 }] };
    const rawPrice = PriceUtils.convertDecimalToNumber(product.price);
    const currentIsPhantom = rawPrice === 0 || (product.quantityStock === 0 && product.quantityStore === 0);

    const realRows = currentIsPhantom
      ? []
      : await prisma.product.findMany({
          where: { AND: [activeInCategory, realFilter, afterCurrent] },
          orderBy: listingOrder,
          take: SIMILAR_LIMIT,
          select: similarSelect,
        });
    const remaining = SIMILAR_LIMIT - realRows.length;
    const phantomRows =
      remaining > 0
        ? await prisma.product.findMany({
            where: { AND: [activeInCategory, phantomFilter, ...(currentIsPhantom ? [afterCurrent] : [])] },
            orderBy: listingOrder,
            take: remaining,
            select: similarSelect,
          })
        : [];

    const category = product.category;
    const parent = category?.parent ?? null;

    return ok({
      product: {
        id: product.id,
        slug: product.slug,
        title: product.title,
        sku: product.sku,
        code: product.code,
        reference: product.sku ?? product.code,
        brand,
        description: product.description,
        specs: product.description ? parseDescriptionRows(product.description) : [],
        price,
        currency: product.currency,
        isActive: product.isActive,
        quantityStore: product.quantityStore,
        quantityStock: product.quantityStock,
        side: product.side,
        images: product.images.map((i) => ({ url: i.url })),
        oeReferences: normalizeCrossCodes(crossCode).filter((i) => i.name && i.code),
        category: category ? { name: trName(category), slug: category.slug } : null,
        parentCategory: parent ? { name: trName(parent), slug: parent.slug } : null,
      },
      similar: [...realRows, ...phantomRows].map((item) => ({
        id: item.id,
        slug: item.slug,
        title: item.title,
        sku: item.sku ?? item.code,
        imageUrl: item.images[0]?.url ?? null,
        price: PriceUtils.getPrice(item.price, pct, role),
      })),
    });
  } catch (e) {
    return fail(errorMessage(e), 500);
  }
}
