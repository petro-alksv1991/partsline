import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Role, type Prisma } from '@prisma/client';
import { PriceUtils } from '@/utils/common/price.utils';
import { PAGE_SIZE } from '@/utils/app-constants';
import { markerCodeNorms } from '@/lib/cross-codes';
import { isUniversalCategory } from '@/lib/matching/universal';
import { readVehicleOemSet } from '@/lib/matching/vehicle-oem-cache';
import {
  filterProductIds,
  loadCategoryAttributeFilters,
  parseAttributeFilters,
  withAttributeFilters,
} from '@/lib/category-attribute-filters';

export const runtime = 'nodejs';

// ─────────────────────────────────────────────────────────────────────────────
// Universalité centralisée dans lib/matching/universal.ts (consommables hors filtre OEM).
// 'climatisation' виключено: компресор/конденсор/вентилятор специфічні для авто.

// Поля продукту, потрібні для DTO — уникаємо SELECT *
const PRODUCT_SELECT = {
  id:            true,
  slug:          true,
  title:         true,
  code:          true,
  description:   true,
  price:         true,
  quantityStore: true,
  quantityStock: true,
  side:          true,
  images: { select: { url: true }, take: 1, orderBy: { position: 'asc' as const } },
} as const;

// Порядок за наявністю, як на сторінці пошуку (storefrontOrderSql у lib/product-search.ts):
// спочатку «En stock» (quantityStore), потім лише «Entrepôt de transit» (quantityStock), решта в кінці.
const IN_STORE_WHERE     = { quantityStore: { gt: 0 } };
const TRANSIT_ONLY_WHERE = { quantityStore: { lte: 0 }, quantityStock: { gt: 0 } };

const PRODUCT_ORDER = [{ createdAt: 'desc' as const }, { id: 'desc' as const }];

function stockRank(p: { quantityStore: number; quantityStock: number }): number {
  if (p.quantityStore > 0) return 0;
  if (p.quantityStock > 0) return 1;
  return 2;
}

// Сторінка віртуального списку, складеного з груп, що йдуть одна за одною.
// Групи не мають перетинатися, інакше товар потрапить у список двічі.
async function findGroupedPage(groups: Prisma.ProductWhereInput[], page: number) {
  const counts = await Promise.all(groups.map((where) => prisma.product.count({ where })));
  const start = (page - 1) * PAGE_SIZE;
  const end   = start + PAGE_SIZE;

  let offset = 0;
  const queries = groups.map((where, index) => {
    const groupStart = offset;
    offset += counts[index];
    const from = Math.max(start, groupStart);
    const take = Math.min(end, offset) - from;
    if (take <= 0) return Promise.resolve([]);
    return prisma.product.findMany({
      where,
      orderBy: PRODUCT_ORDER,
      select:  PRODUCT_SELECT,
      skip:    from - groupStart,
      take,
    });
  });

  return { rows: (await Promise.all(queries)).flat(), totalCount: offset };
}

export async function GET(req: NextRequest) {
  const sp    = req.nextUrl.searchParams;
  const slug  = sp.get('slug') ?? '';
  const sub   = sp.get('sub')  ?? '';
  const page  = Math.max(1, parseInt(sp.get('page') ?? '1', 10) || 1);
  const ktypeRaw = sp.get('ktype');
  const ktype    = ktypeRaw ? Number(ktypeRaw) : null;
  const markerCodes = [
    ...sp.getAll('crossCode'),
    ...sp.getAll('codeNorm').flatMap((value) => value.split(',')),
  ];
  const codeNorms = markerCodeNorms(markerCodes);
  const attributeFilters = parseAttributeFilters(sp.getAll('attr'));

  if (!slug) return NextResponse.json({ ok: false, error: 'slug requis' }, { status: 400 });

  const categoryWhere = sub
    ? { category: { slug: sub } }
    : { OR: [{ category: { slug } }, { category: { parent: { slug } } }] };

  // Неактивні товари (isActive=false) приховані скрізь — напр. плейсхолдери гами SD-Shafer
  // (0 €/без складу), вимкнені до появи реальної ціни та складу.
  const activeCategoryWhere = { AND: [categoryWhere, { isActive: true }] };

  // Універсальні slug-и (мастила, очисники, рідини) — lib/matching/universal.ts, без OEM-фільтра.
  const isUniversal = isUniversalCategory(slug) || (sub ? isUniversalCategory(sub) : false);

  // Маркер схеми: кожен кроскод нормалізується так само, як у товару, і шукається в ProductCrossCode.codeNorm.
  if (markerCodes.some((value) => value.trim())) {
    const baseWhere = {
      AND: [
        activeCategoryWhere,
        { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
        codeNorms.length
          ? { crossCodes: { some: { codeNorm: { in: codeNorms } } } }
          : { id: -1 },
      ],
    };
    const where = withAttributeFilters(baseWhere, attributeFilters);
    const [session, discount, { rows, totalCount }, filters] = await Promise.all([
      getServerSession(authOptions),
      prisma.discount.findFirst(),
      findGroupedPage(
        [{ AND: [where, IN_STORE_WHERE] }, { AND: [where, TRANSIT_ONLY_WHERE] }],
        page,
      ),
      loadCategoryAttributeFilters(baseWhere),
    ]);
    const userRole: Role = (session?.user?.role as Role) ?? Role.USER;
    const discountPct = discount?.percent ?? 0;
    return NextResponse.json({
      ok: true,
      products: rows.map((p) => toDTO(p, discountPct, userRole)),
      totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / PAGE_SIZE)),
      currentPage: page,
      filtered: true,
      filters,
    });
  }

  // ── Авто вибране, категорія не універсальна: лише кеш OEM (crossCode × точна марка) ──
  if (ktype && !isUniversal) {
    const oem = await readVehicleOemSet(ktype);
    if (oem.status === 'pending') {
      return NextResponse.json({
        ok: true,
        pending: true,
        products: [],
        totalCount: 0,
        totalPages: 1,
        currentPage: page,
        filtered: true,
        filters: [],
      });
    }
    if (oem.status === 'error') {
      return NextResponse.json(
        { ok: false, error: 'Erreur lors du chargement des produits.' },
        { status: 502 },
      );
    }

    const [session, discount, allInCategory] = await Promise.all([
      getServerSession(authOptions),
      prisma.discount.findFirst(),
      prisma.product.findMany({
        where: {
          AND: [
            activeCategoryWhere,
            { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
          ],
        },
        select: PRODUCT_SELECT,
        orderBy: PRODUCT_ORDER,
      }),
    ]);

    const ids = allInCategory.map(p => p.id);
    const oemNumbers = [...oem.numbers];
    const crossRows = ids.length && oemNumbers.length
      ? await prisma.productCrossCode.findMany({
          where: { productId: { in: ids }, codeNorm: { in: oemNumbers } },
          select: { productId: true },
        })
      : [];
    const matchedIds = new Set(crossRows.map(r => r.productId));
    // sort стабільний: усередині групи лишається порядок із БД.
    const matched = allInCategory
      .filter(p => matchedIds.has(p.id))
      .sort((a, b) => stockRank(a) - stockRank(b));
    const matchedProductIds = matched.map((product) => product.id);
    const [filters, allowedIds] = await Promise.all([
      matchedProductIds.length
        ? loadCategoryAttributeFilters({ id: { in: matchedProductIds } })
        : Promise.resolve([]),
      filterProductIds(matchedProductIds, attributeFilters),
    ]);
    const filteredMatched = attributeFilters.length
      ? matched.filter((product) => allowedIds.has(product.id))
      : matched;

    const userRole: Role = (session?.user?.role as Role) ?? Role.USER;
    const discountPct = discount?.percent ?? 0;
    const totalCount = filteredMatched.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const paged = filteredMatched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    return NextResponse.json({
      ok: true,
      products: paged.map(p => toDTO(p, discountPct, userRole)),
      totalCount,
      totalPages,
      currentPage: page,
      filtered: true,
      filters,
    });
  }


  // ── Шлях без OEM-фільтра ─────────────────────────────────────────────────

  // Продукти-привиди: price=0 АБО повністю без складу (quantityStock=0 І quantityStore=0).
  // Це плейсхолдери «під замовлення» (напр. гама SD-Shafer). Завжди в КІНЦІ списку,
  // після всіх реальних товарів, незалежно від сортування — щоб не витісняти реальний
  // стік на початок категорії (universal-шлях не фільтрує склад, на відміну від OEM-шляху).
  const phantomFilter = {
    OR: [
      { price: 0 },
      { quantityStock: 0, quantityStore: 0 },
    ],
  };
  const groups = [
    { price: { gt: 0 }, ...IN_STORE_WHERE },
    { price: { gt: 0 }, ...TRANSIT_ONLY_WHERE },
    phantomFilter,
  ].map((group) => withAttributeFilters({ AND: [activeCategoryWhere, group] }, attributeFilters));

  const [session, discount, { rows: rawProducts, totalCount }, filters] = await Promise.all([
    getServerSession(authOptions),
    prisma.discount.findFirst(),
    findGroupedPage(groups, page),
    loadCategoryAttributeFilters(activeCategoryWhere),
  ]);

  const userRole: Role = (session?.user?.role as Role) ?? Role.USER;
  const discountPct    = discount?.percent ?? 0;

  return NextResponse.json({
    ok: true,
    products:    rawProducts.map(p => toDTO(p, discountPct, userRole)),
    totalCount,
    totalPages:  Math.max(1, Math.ceil(totalCount / PAGE_SIZE)),
    currentPage: page,
    filtered:    true,
    filters,
  });
}

// Визначає бренд продукту за назвою.
//
// Формати назв у БД:
//   "SAK1161 Shafer MB C (A/C/S/W205)..."  → Pattern 1: код + марка в Title Case
//   "52-00159-SX STELLOX lower ball joint" → Pattern 2: ALL-CAPS після коду
//   "Filtre à carburant BOSCH F 026 402 082" → Pattern 2: ALL-CAPS в середині
//   "Silent bloc FEBI BILSTEIN 07200"        → Pattern 2: ALL-CAPS (кілька слів)
//   "Compresseur NISSENS NIS 890044"         → Pattern 2: зупинка перед prefix артикулу
//
// Pattern 1: перше слово — код (є і цифри, і букви), друге — марка в Title Case
//   "SAK1161 Shafer MB C..." → "Shafer"
// Pattern 2: ALL-CAPS слово, але НЕ код моделі авто (ALL-CAPS + "(" = ігнорувати)
//   "GLC (C/X253)" → ігнорується; "BOSCH F026..." → "BOSCH"
function extractProductBrand(title: string): string | null {
  const words = title.split(/\s+/);

  // Pattern 1 — код статті (є і цифри, і великі літери) → наступне слово Title Case = марка
  if (words.length >= 2) {
    const first  = words[0];
    const second = words[1];
    if (/\d/.test(first) && /[A-Z]/.test(first) && /^[A-Z][a-z]{2,}/.test(second)) {
      return second;
    }
  }

  // Pattern 2 — ALL-CAPS марка будь-де в назві
  const brandWords: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word     = words[i];
    const nextWord = words[i + 1] ?? '';
    if (/^[A-Z][A-Z+.\-/]{2,}$/.test(word)) {
      // ALL-CAPS токен перед "(" — код моделі авто ("GLC (C/X253)") → пропустити
      if (/^\(/.test(nextWord)) continue;
      // Короткий токен після зібраної марки + далі число → префікс артикулу → зупинитись
      if (brandWords.length > 0 && word.length <= 4 && /^\d/.test(nextWord)) break;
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
    side: string | null;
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
    side:          p.side,
    images:        p.images.map(i => ({ url: i.url })),
    brand:         extractProductBrand(p.title),
  };
}
