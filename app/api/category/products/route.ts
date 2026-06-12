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

// Поля продукту, потрібні для DTO — уникаємо SELECT *
const PRODUCT_SELECT = {
  id:            true,
  slug:          true,
  title:         true,
  code:          true,
  sku:           true,
  description:   true,
  price:         true,
  quantityStore: true,
  quantityStock: true,
  crossCode:     true,
  images: { select: { url: true }, take: 1, orderBy: { position: 'asc' as const } },
} as const;

export async function GET(req: NextRequest) {
  const t0    = Date.now();
  const sp    = req.nextUrl.searchParams;
  const slug  = sp.get('slug') ?? '';
  const sub   = sp.get('sub')  ?? '';
  const page  = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1);
  const ktypeRaw = sp.get('ktype');
  const ktype    = ktypeRaw ? Number(ktypeRaw) : null;

  if (!slug) return NextResponse.json({ ok: false, error: 'slug requis' }, { status: 400 });

  const categoryWhere = sub
    ? { category: { slug: sub } }
    : { OR: [{ category: { slug } }, { category: { parent: { slug } } }] };

  const isUniversal =
    UNIVERSAL_CATEGORIES.includes(slug) || (sub ? UNIVERSAL_CATEGORIES.includes(sub) : false);

  // ── Шлях з OEM-фільтром (ktype + не-universal) ──────────────────────────
  if (ktype && !isUniversal) {
    const tParallel0 = Date.now();

    // Session, discount і TecDoc запускаються паралельно
    const [session, discount, articlesResult] = await Promise.all([
      getServerSession(authOptions),
      prisma.discount.findFirst(),
      getArticlesByVehicle({
        kTypeNumber:    ktype,
        articleCountry: 'FR',
        lang:           'fr',
        page:           1,
        perPage:        100,
      }).catch(() => ({ articles: [], totalMatchingArticles: 0 })),
    ]);

    const parallelMs = Date.now() - tParallel0;

    const userRole: Role  = (session?.user?.role as Role) ?? Role.USER;
    const discountPct     = discount?.percent ?? 0;
    const oemSet          = buildOemSet(articlesResult.articles);

    const tPrisma0 = Date.now();
    const allInCategory = await prisma.product.findMany({
      where: {
        ...categoryWhere,
        OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
      },
      select:  PRODUCT_SELECT,
      orderBy: [{ createdAt: 'desc' }],
    });
    const prismaMs = Date.now() - tPrisma0;

    const tOem0      = Date.now();
    const matched    = allInCategory.filter(p => matchesOemSet(p, oemSet));
    const oemMs      = Date.now() - tOem0;
    const filteredByOem = matched.length > 0;
    const products   = filteredByOem ? matched : allInCategory;

    const totalMs = Date.now() - t0;
    console.log('PERF category (ktype):', {
      ktype,
      slug,
      sub,
      parallelMs,
      prismaMs,
      oemMs,
      totalMs,
      oemSetSize:     oemSet.size,
      dbProducts:     allInCategory.length,
      matchedProducts: matched.length,
    });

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

  // ── Шлях без OEM-фільтра ─────────────────────────────────────────────────

  const tParallel0 = Date.now();
  const [session, discount, [rawProducts, totalCount]] = await Promise.all([
    getServerSession(authOptions),
    prisma.discount.findFirst(),
    Promise.all([
      prisma.product.findMany({
        where:   categoryWhere,
        orderBy: [{ createdAt: 'desc' }],
        select:  PRODUCT_SELECT,
        skip:    (page - 1) * PAGE_SIZE,
        take:    PAGE_SIZE,
      }),
      prisma.product.count({ where: categoryWhere }),
    ]),
  ]);
  const parallelMs = Date.now() - tParallel0;

  const userRole: Role = (session?.user?.role as Role) ?? Role.USER;
  const discountPct    = discount?.percent ?? 0;
  const totalMs        = Date.now() - t0;

  console.log('PERF category (no ktype):', {
    slug,
    sub,
    parallelMs,
    totalMs,
    products: rawProducts.length,
  });

  return NextResponse.json({
    ok: true,
    products:    rawProducts.map(p => toDTO(p, discountPct, userRole)),
    totalCount,
    totalPages:  Math.max(1, Math.ceil(totalCount / PAGE_SIZE)),
    currentPage: page,
    filtered:    true,
  });
}

// Визначає бренд продукту, скануючи слова назви.
// Реальні формати назв у БД:
//   "52-00159-SX STELLOX lower ball joint"      → ALL-CAPS після коду
//   "Filtre à carburant BOSCH F 026 402 082"    → ALL-CAPS в середині
//   "Silent bloc FEBI BILSTEIN 07200"           → ALL-CAPS перед числовим кодом
//   "Compresseur NISSENS NIS 890044"            → "NIS" — префікс артикулу, зупиняємось
// Правила:
//   - Слово бренду: тільки великі літери/крапки/дефіси (БЕЗ цифр), мінімум 3 символи
//   - Якщо вже зібрали бренд і наступне слово ≤4 букв + далі число → це префікс артикулу
function extractProductBrand(title: string): string | null {
  const words = title.split(/\s+/);
  const brandWords: string[] = [];

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (/^[A-Z][A-Z+.\-/]{2,}$/.test(word)) {
      // Короткий ALL-CAPS токен після зібраного бренду + наступне слово — число → префікс артикулу
      if (brandWords.length > 0 && word.length <= 4 && /^\d/.test(words[i + 1] ?? '')) break;
      brandWords.push(word);
    } else {
      if (brandWords.length > 0) break;
    }
  }

  return brandWords.length > 0 ? brandWords.join(' ') : null;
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
    brand:         extractProductBrand(p.title),
  };
}
