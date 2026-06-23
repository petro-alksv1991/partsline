import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import { PriceUtils } from '@/utils/common/price.utils';
import { PAGE_SIZE } from '@/utils/app-constants';
import { getArticlesByVehicle, getVehicleDetails, searchArticlesByOem, getAssemblyGroupFacets } from '@/lib/tecdoc';
import { buildOemSet, extractEngineCode, matchAndScoreOemSet, normalize, getRefs } from '@/lib/oem-match';
import {
  normalizeWords, wordMatchScore, FR_STOPWORDS, FALSE_POSITIVE_PREFIXES,
  SLUG_NODEID_OVERRIDE, SLUG_SYNONYMS,
} from '@/lib/category-match';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

// ── Резолюція assemblyGroupNodeId ────────────────────────────────────────────

// Кеш рівня процесу видалено тут — перенесено в resolveNodeIds нижче.


// Кеш: number[] — усі релевантні nodeId для пари slug/ktype.
// Кілька nodeId → об'єднання артикулів TecDoc → максимальний oemSet.
const nodeIdCache = new Map<string, number[]>();


// ── Залишкові NODE_NULL (2026-06-20) — override за kType, якщо з'явиться сумісний склад.
//
// Синоніми вище перевірено на kType=119579 (Sprinter 214 CDI). Ці 3 kType мають
// інший набір фасет, де синонім не досягає 0.6.
//
//  'intercooler'                              → kType=32161 (E-Class W212 DB-925-NC)
//     синонім "refroidisseur air suralimentation" → score=0.00 (фасета відсутня для W212)
//
//  'rservoirs-de-carburant-et-composants-associs' → kType=32161 (E-Class W212 DB-925-NC)
//     синонім "reservoir carburant piece" → score=0.33 (фасета відсутня для W212)
//
//  'kit-d-embrayage-et-volant-moteur'         → kType=32161 (W212) + kType=108006 (C-Class W205)
//     синонім "kit embrayage volant" → score=0.20 (Mercedes не публікує kit-embrayage у TecDoc)

// Повертає список assemblyGroupNodeIds для slug категорії. Коли кілька груп релевантні,
// повертає ВСІ → TecDoc отримує масив → об'єднання артикулів → максимальний oemSet.
async function resolveNodeIds(ktype: number, sub: string): Promise<number[]> {
  const key = `${ktype}:${sub}`;
  if (nodeIdCache.has(key)) return nodeIdCache.get(key)!;

  // Пряме відображення для категорій, де жодна фасета TecDoc не досягає 0.6
  const override = SLUG_NODEID_OVERRIDE[sub];
  if (override) {
    nodeIdCache.set(key, override);
    return override;
  }

  const facets   = await getAssemblyGroupFacets(ktype, 'P', 'FR', 'fr').catch(() => []);
  const subWords = normalizeWords(sub.replace(/-/g, ' '));
  const keyWords = subWords.filter(w => w.length >= 5 && !FR_STOPWORDS.has(w));

  let bestNodeId: number | null = null;
  let bestScore = 0;

  const scored = facets.map(f => {
    const gWords   = normalizeWords(f.assemblyGroupName);
    const score    = wordMatchScore(subWords, gWords);
    const gText    = f.assemblyGroupName.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const keyHits  = keyWords.filter(kw => gText.includes(kw)).length;
    const keyScore = keyWords.length > 0 ? keyHits / keyWords.length : 0;
    return { nodeId: f.assemblyGroupNodeId, name: f.assemblyGroupName, score: +score.toFixed(3), keyScore: +keyScore.toFixed(3) };
  });

  for (const s of scored) {
    if (s.score > bestScore) { bestScore = s.score; bestNodeId = s.nodeId; }
  }

  if (process.env.TECDOC_DIAG === '1') {
    const top10   = [...scored].sort((a, b) => b.score - a.score).filter(x => x.score > 0).slice(0, 10);
    const keyHits = scored.filter(x => x.keyScore > 0).sort((a, b) => b.keyScore - a.keyScore).slice(0, 10);
    console.info(JSON.stringify({
      msg: 'PROD_DIAG: resolveNodeId scores', ktype, sub, subWords, keyWords, top10, keyHits,
    }));
  }

  let nodeIds: number[];

  if (bestScore >= 0.6) {
    // Пряме пряме зіставлення: одна група
    nodeIds = bestNodeId ? [bestNodeId] : [];
  } else {
    // Синонім: альтернативна фраза для slug із нестандартним словником TecDoc
    const syn = SLUG_SYNONYMS[sub];
    if (syn) {
      const synWords = normalizeWords(syn);
      let synBestScore = 0;
      for (const f of facets) {
        const sc = wordMatchScore(synWords, normalizeWords(f.assemblyGroupName));
        if (sc > synBestScore) synBestScore = sc;
      }
      if (synBestScore >= 0.6) {
        // Збираємо всі nodeId з максимальним score (EGR → [100791, 100542],
        // réservoir carburant → [101760, 100216, 101763], arbre → [100062, 100703])
        nodeIds = facets
          .filter(f => wordMatchScore(synWords, normalizeWords(f.assemblyGroupName)) === synBestScore)
          .map(f => f.assemblyGroupNodeId)
          .filter((id, i, arr) => arr.indexOf(id) === i);
        nodeIdCache.set(key, nodeIds);
        return nodeIds;
      }
    }

    // Ключовий fallback: усі релевантні групи (keyScore ≥ 0.5), без хибних позитивів.
    // Кілька nodeId → TecDoc запит одним викликом → об'єднання артикулів → max oemSet.
    const keyBestScore = Math.max(0, ...scored.map(s => s.keyScore));
    if (keyBestScore >= 0.5) {
      const deaccent = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
      let candidates = scored
        .filter(s => s.keyScore >= 0.5)
        .filter(s => !FALSE_POSITIVE_PREFIXES.some(fp => {
          const n = deaccent(s.name);
          return n.startsWith(fp) || n.includes(` ${fp}`);
        }));

      // Garde-fou anti-mot-générique : un keyword filler (ex. "composant" → 62 facettes
      // "X/composants") gonfle la résolution à des dizaines de nodeId sans rapport.
      // Si la résolution est anormalement large (>10 nodeId) et qu'il y a ≥2 keywords,
      // on resserre sur le mot-clé le PLUS DISTINCTIF (présent dans le moins de facettes).
      if (candidates.length > 10 && keyWords.length > 1) {
        const freq = (kw: string) => scored.filter(s => deaccent(s.name).includes(kw)).length;
        const rarest = [...keyWords].sort((a, b) => freq(a) - freq(b))[0];
        const before = candidates.length;
        candidates = candidates.filter(s => deaccent(s.name).includes(rarest));
        logger.warn(
          { ktype, sub, before, after: candidates.length, rarest },
          'resolveNodeId: fallback keyScore trop large → resserré sur le mot-clé distinctif',
        );
      }

      nodeIds = candidates
        .map(s => s.nodeId)
        .filter((id, i, arr) => arr.indexOf(id) === i); // дедуплікація
    } else {
      nodeIds = [];
    }
  }

  nodeIdCache.set(key, nodeIds);
  return nodeIds;
}

// ─────────────────────────────────────────────────────────────────────────────

const UNIVERSAL_CATEGORIES = [
  'lubrifiants',
  'nettoyant-et-absorbant',
  'pneus-jantes-et-accessoires',
  // 'climatisation' видалено: компресор/конденсор/вентилятор — специфічні для авто,
  // підкатегорії проходять resolveNodeId + OEM filter як усі інші.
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

  // Неактивні товари (isActive=false) приховані скрізь — напр. плейсхолдери гами SD-Shafer
  // (0 €/без складу), вимкнені до появи реальної ціни та складу.
  const activeCategoryWhere = { AND: [categoryWhere, { isActive: true }] };

  const isUniversal =
    UNIVERSAL_CATEGORIES.includes(slug) || (sub ? UNIVERSAL_CATEGORIES.includes(sub) : false);

  // ── Шлях з OEM-фільтром (ktype + не-universal) ──────────────────────────
  if (ktype && !isUniversal) {
    const log = logger.child({ handler: 'GET /api/category/products' });

    // Визначаємо assemblyGroupNodeId динамічно: порівнюємо slug підкатегорії
    // з назвами assembly groups TecDoc (кешується в пам'яті процесу).
    // Без nodeId TecDoc повертає усі ~1000+ артикулів авто без фільтру категорії
    // → тільки перші 100 → тихе відсікання потрібних артикулів.
    const assemblyGroupNodeIds = await resolveNodeIds(ktype, sub || slug);
    if (assemblyGroupNodeIds.length === 0) {
      log.warn(
        { ktype, slug, sub },
        'WARN: assemblyGroupNodeId не знайдено для цієї категорії — fetch TecDoc без фільтру, ризик трункації',
      );
    }

    // Сесія, знижка і TecDoc запускаються паралельно
    const [session, discount, articlesResult, vehicleDetails] = await Promise.all([
      getServerSession(authOptions),
      prisma.discount.findFirst(),
      getArticlesByVehicle({
        kTypeNumber:          ktype,
        // Масив nodeId → TecDoc повертає об'єднання артикулів усіх груп.
        // Пусто → без фільтру (ризик трункації 1730+ арт., але Step C компенсує).
        assemblyGroupNodeIds: assemblyGroupNodeIds.length > 0 ? assemblyGroupNodeIds : undefined,
        articleCountry:       'FR',
        lang:                 'fr',
        page:                 1,
        perPage:              1000, // 1 виклик = весь набір (без троункації >100, див. lib/tecdoc)
      }).catch(() => ({ articles: [], totalMatchingArticles: 0 })),
      getVehicleDetails(ktype).catch(() => null),
    ]);

    const userRole: Role  = (session?.user?.role as Role) ?? Role.USER;
    const discountPct     = discount?.percent ?? 0;
    const enginePrefix    = vehicleDetails?.engineCode?.match(/\d{3}/)?.[0];
    const oemSet          = buildOemSet(articlesResult.articles);

    const allInCategory = await prisma.product.findMany({
      where: {
        AND: [
          activeCategoryWhere,
          { OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
        ],
      },
      select:  PRODUCT_SELECT,
      orderBy: [{ createdAt: 'desc' }],
    });

    if (process.env.TECDOC_DIAG === '1') {
      // Трасування: яка ref спричинила збіг — для аудиту хибних позитивів
      // (напр. DENSO генерична ref vs справжня OEM-реф виробника авто).
      const diagMatchTrace = allInCategory.map(p => {
        const refs        = getRefs(p);
        const matchedRefs = refs.map(r => normalize(r)).filter(n => oemSet.has(n));
        return {
          sku:         p.sku,
          score:       matchAndScoreOemSet(p, oemSet, enginePrefix),
          matchedRefs: matchedRefs.slice(0, 6),
        };
      });

      log.info({
        ktype,
        slug,
        sub,
        resolvedNodeIds:       assemblyGroupNodeIds,
        enginePrefix,
        totalArticlesFetched:  articlesResult.articles.length,
        totalMatchingArticles: articlesResult.totalMatchingArticles,
        oemSetSize:            oemSet.size,
        dbStockCount:          allInCategory.length,
        diagMatchTrace,
      }, 'PROD_DIAG: category route fetch check');
    }

    const scoreAll = (set: Set<string>) =>
      allInCategory
        .map(p => ({ p, score: matchAndScoreOemSet(p, set, enginePrefix) }))
        .filter(x => x.score >= 0);

    let scored = scoreAll(oemSet);

    // Step C: якщо немає підтверджених збігів (лише score=0 або порожньо) —
    // шукаємо за OEM двигуна напряму, щоб знайти правильні cross-ref.
    const noConfirmedMatch = scored.length === 0 || scored.every(x => x.score === 0);
    if (noConfirmedMatch && enginePrefix) {
      const engineFamilyOems: string[] = [];
      for (const a of articlesResult.articles) {
        for (const o of a.oemNumbers) {
          const n = normalize(o.articleNumber);
          const code = extractEngineCode(n);
          if (code === enginePrefix && !engineFamilyOems.includes(n)) {
            engineFamilyOems.push(n);
            if (engineFamilyOems.length >= 5) break;
          }
        }
        if (engineFamilyOems.length >= 5) break;
      }
      const fallbackOem = engineFamilyOems[0] ?? `A${enginePrefix}`;
      const fallbackArticles = await searchArticlesByOem(fallbackOem, {
        kTypeNumber:          ktype,
        assemblyGroupNodeIds: assemblyGroupNodeIds[0],
      }).catch(() => []);
      for (const oem of buildOemSet(fallbackArticles)) {
        oemSet.add(oem);
      }
      scored = scoreAll(oemSet);
    }

    scored.sort((a, b) => b.score - a.score);

    // Ручні overrides — коригують gaps TecDoc без зміни основного OEM-флоу.
    // 'compatible'   → включити навіть без OEM-збігу (напр. gap FT56322/kType30942)
    // 'incompatible' → виключити навіть якщо TecDoc пов'язує (підтверджений хибний позитив)
    const overrides = await prisma.productKtypeOverride.findMany({
      where:  { kTypeNumber: ktype, productId: { in: allInCategory.map(p => p.id) } },
      select: { productId: true, status: true },
    });
    const overrideMap = new Map(overrides.map(o => [o.productId, o.status]));
    for (const ov of overrides) {
      log.info({ productId: ov.productId, kType: ktype, status: ov.status }, 'KTYPE_OVERRIDE applied');
    }

    const productById  = new Map(allInCategory.map(p => [p.id, p]));
    const oemMatched   = new Set(scored.filter(x => x.score >= 1).map(x => x.p.id));

    const products = [
      ...scored
        .filter(x => x.score >= 1 && overrideMap.get(x.p.id) !== 'incompatible')
        .map(x => x.p),
      ...overrides
        .filter(o => o.status === 'compatible' && !oemMatched.has(o.productId))
        .map(o => productById.get(o.productId))
        .filter((p): p is NonNullable<typeof p> => p !== undefined),
      // Депріоритезація score=0 (OEM збігся, але інша родина двигуна) — показуємо В КІНЦІ,
      // НЕ виключаємо. FEBI 108288 (OEM "642") = реальний linkage на 119579 попри код двигуна.
      // Безпечно: жоден підтверджено сумісний продукт ніколи не ховається; 'incompatible' override
      // лишається єдиним механізмом приховування.
      // TODO(2026-06-22): рішення тимчасове, залежить від відповіді TecAlliance —
      //   "чи декалаж OEM/kType (108288) частий чи поодинокий?". Якщо поодинокий →
      //   повернути сувору ексклюзію (score>=1) + точковий override 'compatible' для 108288.
      //   Якщо частий → депріоритезація стає остаточним рішенням. Переглянути після відповіді.
      ...scored
        .filter(x => x.score === 0 && overrideMap.get(x.p.id) !== 'incompatible')
        .map(x => x.p),
    ];
    const totalCount = products.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const paged      = products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return NextResponse.json({
      ok: true,
      products:    paged.map(p => toDTO(p, discountPct, userRole)),
      totalCount,
      totalPages,
      currentPage: page,
      filtered:    true,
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
  const realFilter = {
    price: { gt: 0 },
    OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
  };
  const realWhere    = { AND: [activeCategoryWhere, realFilter] };
  const phantomWhere = { AND: [activeCategoryWhere, phantomFilter] };

  const [session, discount, realCount, phantomCount] = await Promise.all([
    getServerSession(authOptions),
    prisma.discount.findFirst(),
    prisma.product.count({ where: realWhere }),
    prisma.product.count({ where: phantomWhere }),
  ]);

  const totalCount = realCount + phantomCount;

  // Вікно пагінації над віртуальним списком [реальні… , привиди…].
  // Реальні беруться першими; привиди добираються лише коли сторінка виходить за межі реальних.
  const start       = (page - 1) * PAGE_SIZE;
  const end         = start + PAGE_SIZE;
  const realTake    = Math.max(0, Math.min(end, realCount) - start);
  const phantomSkip = Math.max(0, start - realCount);
  const phantomTake = Math.max(0, end - Math.max(start, realCount));

  const [realRows, phantomRows] = await Promise.all([
    realTake > 0
      ? prisma.product.findMany({
          where:   realWhere,
          orderBy: [{ createdAt: 'desc' }],
          select:  PRODUCT_SELECT,
          skip:    start,
          take:    realTake,
        })
      : Promise.resolve([]),
    phantomTake > 0
      ? prisma.product.findMany({
          where:   phantomWhere,
          orderBy: [{ createdAt: 'desc' }],
          select:  PRODUCT_SELECT,
          skip:    phantomSkip,
          take:    phantomTake,
        })
      : Promise.resolve([]),
  ]);
  const rawProducts = [...realRows, ...phantomRows];

  const userRole: Role = (session?.user?.role as Role) ?? Role.USER;
  const discountPct    = discount?.percent ?? 0;

  return NextResponse.json({
    ok: true,
    products:    rawProducts.map(p => toDTO(p, discountPct, userRole)),
    totalCount,
    totalPages:  Math.max(1, Math.ceil(totalCount / PAGE_SIZE)),
    currentPage: page,
    filtered:    true,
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
