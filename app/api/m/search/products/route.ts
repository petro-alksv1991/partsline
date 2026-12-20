import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { searchStorefrontProductIds } from '@/lib/product-search';
import { STOREFRONT_MIN_QUERY_LEN } from '@/lib/storefront-search';
import { PriceUtils } from '@/utils/common/price.utils';
import { getMobileUser, roleOf } from '@/lib/mobile/auth';
import { discountPercent, errorMessage, fail, ok } from '@/lib/mobile/http';
import { mobileLocale, translationWhere, trName } from '@/lib/mobile/i18n';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SEARCH_PAGE_SIZE = 20;

/** Пошук за назвою, кодом або крос-кодом — як сторінка /search. */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = (sp.get('q') ?? '').trim();
  const page = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1);

  if (q.length < STOREFRONT_MIN_QUERY_LEN) {
    return ok({ products: [], totalCount: 0, totalPages: 1, currentPage: 1, minLength: STOREFRONT_MIN_QUERY_LEN });
  }

  try {
    const [user, pct, found] = await Promise.all([
      getMobileUser(req),
      discountPercent(),
      searchStorefrontProductIds(q, SEARCH_PAGE_SIZE, (page - 1) * SEARCH_PAGE_SIZE, { includeTotal: true }),
    ]);
    const role = roleOf(user);
    const totalCount = found?.total ?? 0;
    const ids = found?.ids ?? [];
    const rows = ids.length
      ? await prisma.product.findMany({
          where: { id: { in: ids } },
          select: {
            id: true,
            slug: true,
            title: true,
            description: true,
            sku: true,
            code: true,
            price: true,
            side: true,
            quantityStore: true,
            quantityStock: true,
            images: { select: { url: true }, take: 1, orderBy: { position: 'asc' } },
            category: { select: { name: true, translations: { ...translationWhere(mobileLocale(req)), select: { name: true } } } },
          },
        })
      : [];
    const order = new Map(ids.map((id, index) => [id, index]));
    rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

    return ok({
      products: rows.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        description: p.description,
        sku: p.sku,
        code: p.code,
        side: p.side,
        price: PriceUtils.getPrice(p.price, pct, role),
        quantityStore: p.quantityStore,
        quantityStock: p.quantityStock,
        images: p.images,
        category: p.category ? trName(p.category) : null,
      })),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / SEARCH_PAGE_SIZE)),
      currentPage: page,
    });
  } catch (e) {
    return fail(errorMessage(e, 'Erreur de recherche.'), 500);
  }
}
