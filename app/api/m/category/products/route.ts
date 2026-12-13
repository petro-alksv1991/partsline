import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { Role } from '@prisma/client';
import { GET as siteCategoryProducts } from '@/app/api/category/products/route';
import { PriceUtils } from '@/utils/common/price.utils';
import { getMobileUser } from '@/lib/mobile/auth';
import { discountPercent } from '@/lib/mobile/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Товари категорії. Та сама логіка, що на сайті (фільтр OEM за ktype, маркери схеми,
 * атрибути, «привиди» в кінці) — викликаємо обробник сайту напряму.
 * Він бачить запит без cookie, тож ціни — роздрібні; для USER_PRO застосовуємо знижку тут.
 */
export async function GET(req: NextRequest) {
  const [response, user] = await Promise.all([siteCategoryProducts(req), getMobileUser(req)]);
  if (user?.role !== Role.USER_PRO) return response;

  const data = await response.json();
  if (!data?.ok || !Array.isArray(data.products)) {
    return NextResponse.json(data, { status: response.status });
  }
  const pct = await discountPercent();
  data.products = data.products.map((p: { price: number }) => ({
    ...p,
    price: PriceUtils.getPrice(p.price, pct, Role.USER_PRO),
  }));
  return NextResponse.json(data, { status: response.status, headers: { 'Cache-Control': 'no-store' } });
}
