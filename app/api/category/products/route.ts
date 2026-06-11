import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import { PriceUtils } from '@/utils/common/price.utils';
import { PAGE_SIZE } from '@/utils/app-constants';
import { getArticlesByVehicle } from '@/lib/tecdoc';
import { buildOemSet, matchesOemSet } from '@/lib/oem-match';

export const runtime = 'nodejs';

const UNIVERSAL_CATEGORIES = [
  'lubrifiants',
  'nettoyant-et-absorbant',
  'climatisation',
  'pneus-jantes-et-accessoires',
];

export async function GET(req: NextRequest) {
  const sp   = req.nextUrl.searchParams;
  const slug = sp.get('slug') ?? '';
  const sub  = sp.get('sub')  ?? '';
  const page = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1);
  const ktypeRaw = sp.get('ktype');
  const ktype    = ktypeRaw ? Number(ktypeRaw) : null;

  if (!slug) return NextResponse.json({ ok: false, error: 'slug requis' }, { status: 400 });

  const session       = await getServerSession(authOptions);
  const userRole: Role = (session?.user?.role as Role) ?? Role.USER;
  const discount      = await prisma.discount.findFirst();
  const discountPct   = discount?.percent ?? 0;

  const categoryWhere = sub
    ? { category: { slug: sub } }
    : { OR: [{ category: { slug } }, { category: { parent: { slug } } }] };

  const isUniversal =
    UNIVERSAL_CATEGORIES.includes(slug) || (sub ? UNIVERSAL_CATEGORIES.includes(sub) : false);

  if (ktype && !isUniversal) {
    const articlesResult = await getArticlesByVehicle({
      kTypeNumber:    ktype,
      articleCountry: 'FR',
      lang:           'fr',
      page:           1,
      perPage:        100,
    }).catch(() => ({ articles: [], totalMatchingArticles: 0 }));

    const oemSet = buildOemSet(articlesResult.articles);

    const allInCategory = await prisma.product.findMany({
      where: {
        ...categoryWhere,
        OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
      },
      include: { images: { take: 1, orderBy: { position: 'asc' } } },
      orderBy: [{ createdAt: 'desc' }],
    });

    const matched      = allInCategory.filter(p => matchesOemSet(p, oemSet));
    const filteredByOem = matched.length > 0;
    const products     = filteredByOem ? matched : allInCategory;

    const totalCount = products.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const paged      = products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return NextResponse.json({
      ok: true,
      products:    paged.map(p => toDTO(p, discountPct, userRole)),
      totalCount,
      totalPages,
      currentPage: page,
      filtered:    filteredByOem,
    });
  }

  // Немає ktype або категорія без прив'язки до авто — повернути всі продукти без OEM-фільтра
  const [rawProducts, totalCount] = await Promise.all([
    prisma.product.findMany({
      where:    categoryWhere,
      orderBy:  [{ createdAt: 'desc' }],
      include:  { images: { take: 1, orderBy: { position: 'asc' } } },
      skip:     (page - 1) * PAGE_SIZE,
      take:     PAGE_SIZE,
    }),
    prisma.product.count({ where: categoryWhere }),
  ]);

  return NextResponse.json({
    ok: true,
    products:    rawProducts.map(p => toDTO(p, discountPct, userRole)),
    totalCount,
    totalPages:  Math.max(1, Math.ceil(totalCount / PAGE_SIZE)),
    currentPage: page,
    filtered:    true,
  });
}

function toDTO(
  p: {
    id: number; slug: string; title: string; code: string | null;
    description: string | null; price: unknown;
    quantityStore: number; quantityStock: number;
    images: { url: string }[];
  },
  discountPct: number,
  role: Role,
) {
  return {
    id:            p.id,
    slug:          p.slug,
    title:         p.title,
    code:          p.code,
    description:   p.description,
    price:         PriceUtils.getPrice(p.price, discountPct, role),
    quantityStore: p.quantityStore,
    quantityStock: p.quantityStock,
    images:        p.images.map(i => ({ url: i.url })),
  };
}
