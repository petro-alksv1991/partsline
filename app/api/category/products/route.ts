import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import { PriceUtils } from '@/utils/common/price.utils';
import { PAGE_SIZE } from '@/utils/app-constants';
import { getArticlesByVehicle, getVehicleDetails, searchArticlesByOem, getAssemblyGroupFacets } from '@/lib/tecdoc';
import { buildOemSet, extractEngineCode, matchAndScoreOemSet, normalize, getRefs } from '@/lib/oem-match';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

// ── Резолюція assemblyGroupNodeId ────────────────────────────────────────────

// Кеш рівня процесу видалено тут — перенесено в resolveNodeIds нижче.

// Нормалізує рядок у масив слів для нечіткого порівняння:
// знімає акценти, lowercase, залишає слова > 1 символу, обрізає "s" (французькі множини).
function normalizeWords(str: string): string[] {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 1)
    .map(w => w.replace(/s$/, ''));
}

// Частка спільних слів (0–1). Якщо ≥ 0.6 — вважаємо збігом.
function wordMatchScore(a: string[], b: string[]): number {
  const setB = new Set(b);
  const matched = a.filter(w => setB.has(w)).length;
  return matched / Math.max(a.length, b.length, 1);
}

// Динамічно визначає TecDoc assemblyGroupNodeId для підкатегорії за назвою slug.
// Використовує getAssemblyGroupFacets (кешується в lib/tecdoc.ts), тому один TecDoc-виклик
// на ktype для всього часу роботи процесу.
// Mots vides français à ignorer dans le matching de catégorie
const FR_STOPWORDS = new Set(['de','du','la','le','les','des','d','l','en','et','un','une','au','aux','par','sur','avec','pour','dans','a']);

// Préfixes de groupes TecDoc qui contiennent un mot-clé par sous-chaîne mais sont
// mécaniquement sans rapport avec les catégories climatisation/compresseur.
// ex: "Turbocompresseur" contient "compresseur" → faux positif.
const FALSE_POSITIVE_PREFIXES = ['turbo', 'joint'];

// Kеш stocke number[] — liste de tous les nodeIds pertinents pour un slug/ktype.
// Plusieurs nodeIds → union des articles TecDoc → oemSet plus complet.
const nodeIdCache = new Map<string, number[]>();

// Retourne la liste des assemblyGroupNodeIds TecDoc pour un slug de catégorie.
// Quand plusieurs groupes sont pertinents (ex: "Climatisation" + "Compresseur/composants"),
// on les retourne TOUS → TecDoc reçoit un tableau → union des articles → oemSet maximal.
async function resolveNodeIds(ktype: number, sub: string): Promise<number[]> {
  const key = `${ktype}:${sub}`;
  if (nodeIdCache.has(key)) return nodeIdCache.get(key)!;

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

  const top10   = [...scored].sort((a, b) => b.score - a.score).filter(x => x.score > 0).slice(0, 10);
  const keyHits = scored.filter(x => x.keyScore > 0).sort((a, b) => b.keyScore - a.keyScore).slice(0, 10);
  console.info(JSON.stringify({
    msg: 'PROD_DIAG: resolveNodeId scores', ktype, sub, subWords, keyWords, top10, keyHits,
  }));

  let nodeIds: number[];

  if (bestScore >= 0.6) {
    // Match exact : un seul groupe, suffisamment précis
    nodeIds = bestNodeId ? [bestNodeId] : [];
  } else {
    // Fallback mot-clé : prendre TOUS les groupes pertinents (keyScore ≥ 0.5),
    // en excluant les faux positifs (turbocompresseur…).
    // On retourne plusieurs nodeIds → TecDoc interroge tous ces groupes en une seule
    // requête → union des articles → oemSet maximal pour cette catégorie.
    const keyBestScore = Math.max(0, ...scored.map(s => s.keyScore));
    if (keyBestScore >= 0.5) {
      nodeIds = scored
        .filter(s => s.keyScore >= 0.5)
        .filter(s => {
          const n = s.name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
          return !FALSE_POSITIVE_PREFIXES.some(fp => n.startsWith(fp) || n.includes(` ${fp}`));
        })
        .map(s => s.nodeId)
        // Dédupliquer (TecDoc peut retourner le même nodeId deux fois)
        .filter((id, i, arr) => arr.indexOf(id) === i);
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
  // 'climatisation' retiré : compresseur/condenseur/pulseur sont véhicule-spécifiques.
  // Les sous-catégories passent par resolveNodeId + OEM filter comme toutes les autres.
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
        // Tableau de nodeIds → TecDoc retourne l'union des articles de tous ces groupes.
        // Vide → pas de filtre (risque troncature sur 1730+ articles, mais Step C compense).
        assemblyGroupNodeIds: assemblyGroupNodeIds.length > 0 ? assemblyGroupNodeIds : undefined,
        articleCountry:       'FR',
        lang:                 'fr',
        page:                 1,
        perPage:              100,
      }).catch(() => ({ articles: [], totalMatchingArticles: 0 })),
      getVehicleDetails(ktype).catch(() => null),
    ]);

    const userRole: Role  = (session?.user?.role as Role) ?? Role.USER;
    const discountPct     = discount?.percent ?? 0;
    const enginePrefix    = vehicleDetails?.engineCode?.match(/\d{3}/)?.[0];
    const oemSet          = buildOemSet(articlesResult.articles);

    const allInCategory = await prisma.product.findMany({
      where: {
        ...categoryWhere,
        OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }],
      },
      select:  PRODUCT_SELECT,
      orderBy: [{ createdAt: 'desc' }],
    });

    // Trace quelle ref a causé le match pour chaque produit — permet d'auditer
    // les faux positifs (match via ref DENSO générique vs ref OEM constructeur réelle).
    const diagMatchTrace = allInCategory.map(p => {
      const refs       = getRefs(p);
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

    // Overrides manuels — corrigent les gaps TecDoc sans toucher au flux OEM standard.
    // 'compatible'   → inclus même sans match OEM (ex: gap FT56322/kType30942)
    // 'incompatible' → exclus même si TecDoc le lie (faux positif confirmé)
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
