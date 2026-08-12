import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Role } from '@prisma/client';
import { PriceUtils } from '@/utils/common/price.utils';
import { PAGE_SIZE } from '@/utils/app-constants';
import { getArticlesByVehicle, getVehicleDetails, searchArticlesByOem, inferLinkageTargetType, countArticleVehicleLinkage, DEFAULT_TECDOC_PARAMS } from '@/lib/tecdoc';
import { buildOemSet, extractEngineCode, matchAndScoreOemSet, normalize, getRefs } from '@/lib/oem-match';
import { resolveNodeIds, resolveNodeIdsDynamic, cacheSegmentNodeIds, sharePartType } from '@/lib/category-match';
import { MATCHING_V2, MATCHING_V4, BRAKE_VARIANT_FILTER, MATCHING_OE_GATE, classifyStockBinary, classifyStockV4 } from '@/lib/matching/apply';
import { v4PathOf } from '@/lib/matching/v4';
import { isUniversalCategory } from '@/lib/matching/universal';
import { brakeVariantFacet, isBrakeVariantSlug } from '@/lib/matching/brake-variant-facet';
import { oeGateHidden, isOeGateSlug } from '@/lib/matching/oe-gate';
import type { BrakeVariant } from '@/lib/matching/brake-variants';
import { isSensitiveSlug } from '@/lib/matching/constructor-groups';
import { genericIdsForSlug } from '@/lib/matching/generic-ids';
import brandStatusJson from '@/lib/tecdoc-brand-status.json';
import { getLinkageCached, setLinkageCached } from '@/lib/linkage-cache';
import logger from '@/lib/logger';

export const runtime = 'nodejs';

// ── Piste 3 — статус якості постачальника TecDoc (getBrands, застиглий кеш lib/tecdoc-brand-status.json) ──
// Ключ = mfrName у ВЕРХНЬОМУ регістрі → 'PDS' (Premier) | 'CDS' (Certified). Використовується ЛИШЕ
// як розв'язувач за РІВНОГО score (порядок показу), ніколи для включення/виключення продукту.
const BRAND_STATUS: Record<string, string> = brandStatusJson as Record<string, string>;
function brandStatusRank(title: string): number {
  const b = extractProductBrand(title);
  if (!b) return 0;
  const s = BRAND_STATUS[b.toUpperCase().trim()];
  return s === 'PDS' ? 2 : s === 'CDS' ? 1 : 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Universalité centralisée dans lib/matching/universal.ts (consommables hors filtre OEM).
// 'climatisation' виключено: компресор/конденсор/вентилятор специфічні для авто.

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
  // crossCode VOLONTAIREMENT ABSENT (cf. app/api/search/results/route.ts) : colonne la plus lourde du
  // stock (~2882 car. de moyenne), inutile au canal v4_pair dont la décision repose sur legacyArticleId.
  // Chargé à la demande ci-dessous pour les seuls produits dont le verdict en dépend.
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

  // SOURCE UNIQUE (lib/matching/universal.ts) : union slug ∪ id ∪ catégories chimiques. Avant, cette
  // route ne connaissait que 7 slugs, alors que la page plaque utilisait 19 ids — d'où des verdicts
  // divergents entre les deux pages. Les 11 catégories chimiques y entrent aussi : juger un lave-glace
  // ou un liquide de frein par correspondance OE n'a aucun sens physique et donnait un résultat arbitraire.
  const isUniversal = isUniversalCategory(slug) || (sub ? isUniversalCategory(sub) : false);

  // ── Шлях з OEM-фільтром (ktype + не-universal) ──────────────────────────
  if (ktype && !isUniversal) {
    const log = logger.child({ handler: 'GET /api/category/products' });

    // Визначаємо assemblyGroupNodeId динамічно: порівнюємо slug підкатегорії
    // з назвами assembly groups TecDoc (кешується в пам'яті процесу).
    // Без nodeId TecDoc повертає усі ~1000+ артикулів авто без фільтру категорії
    // → тільки перші 100 → тихе відсікання потрібних артикулів.
    const { nodeIds: assemblyGroupNodeIds } = await resolveNodeIds(ktype, sub || slug);
    if (assemblyGroupNodeIds.length === 0) {
      log.warn(
        { ktype, slug, sub },
        'WARN: assemblyGroupNodeId не знайдено для цієї категорії — fetch TecDoc без фільтру, ризик трункації',
      );
    }

    // Сесія, знижка і TecDoc запускаються паралельно
    const [session, discount, initialArticles, vehicleDetails] = await Promise.all([
      getServerSession(authOptions),
      prisma.discount.findFirst(),
      getArticlesByVehicle({
        kTypeNumber:          ktype,
        // Масив nodeId → TecDoc повертає об'єднання артикулів усіх груп.
        // Пусто → без фільтру (ризик трункації 1730+ арт., але Step C компенсує).
        assemblyGroupNodeIds: assemblyGroupNodeIds.length > 0 ? assemblyGroupNodeIds : undefined,
        // 'generic' = articleNumber+oemNumbers+genericArticleDescription (БЕЗ зображень).
        // Опис живить blocklist під-компонентів buildOemSet ТА запобіжник sharePartType гейта
        // → один запит замість двох.
        fields:               'generic',
        ...DEFAULT_TECDOC_PARAMS,
        page:                 1,
        perPage:              1000, // 1 виклик = весь набір (без відсікання >100, див. lib/tecdoc)
      }).catch(() => ({ articles: [], totalMatchingArticles: 0 })),
      getVehicleDetails(ktype).catch(() => null),
    ]);

    // Результат TecDoc і використані nodeId — змінні: динамічний fallback нижче може
    // їх замінити, якщо фіксований nodeId не маршрутизує для цього сегмента авто.
    let articlesResult = initialArticles;
    let usedNodeIds    = assemblyGroupNodeIds;

    const userRole: Role  = (session?.user?.role as Role) ?? Role.USER;
    const discountPct     = discount?.percent ?? 0;
    const enginePrefix    = vehicleDetails?.engineCode?.match(/\d{3}/)?.[0];

    // Реальний тип linkage цього авто (Sprinter 32870→'L', Golf 59067→'V'…).
    // Береться з vehicleDetails БЕЗ додаткового виклику; inferLinkageTargetType — запасний
    // (теж кешований). Запит артикулів за id ідентичний для 'P'/'L'/'V' (id фіксує авто),
    // тож точний тип служить для коректного дерева fallback + структурного логування.
    const linkageType = vehicleDetails?.subLinkageTargetType ?? await inferLinkageTargetType(ktype);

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

    // ── Динамічний fallback за сегментом ───────────────────────────────────────
    // фіксований nodeId → 0 артикулів TecDoc, АЛЕ стік DB цієї категорії не порожній
    // → фіксоване дерево не маршрутизує для цього сегмента авто (причина 4 багів Andrij:
    // courroie-distribution 100411 відсутній у дереві VW). Резолвимо на льоту на РЕАЛЬНОМУ
    // дереві авто (resolveNodeIdsDynamic ігнорує overrides), re-fetch і кешуємо за (kType+slug).
    // Пара frozen→resolved логується (NODEID_FALLBACK) → матеріал для SLUG_NODEID_OVERRIDE_BY_SEGMENT
    // без ручного переаудиту.
    if (articlesResult.articles.length === 0 && allInCategory.length > 0) {
      const dyn     = await resolveNodeIdsDynamic(ktype, sub || slug, linkageType).catch(() => null);
      const sameSet = dyn != null && JSON.stringify([...dyn.nodeIds].sort()) === JSON.stringify([...usedNodeIds].sort());
      if (dyn && dyn.nodeIds.length > 0 && !sameSet) {
        const refetched = await getArticlesByVehicle({
          kTypeNumber:          ktype,
          assemblyGroupNodeIds: dyn.nodeIds,
          linkageTargetType:    linkageType,
          fields:               'generic',
          ...DEFAULT_TECDOC_PARAMS,
          page:                 1,
          perPage:              1000,
        }).catch(() => null);
        log.warn(
          { ktype, slug, sub, linkageType, frozenNodeIds: usedNodeIds, resolvedNodeIds: dyn.nodeIds,
            matchedNames: dyn.bestMatch, via: dyn.via, refetched: refetched?.articles.length ?? 0 },
          'NODEID_FALLBACK: nodeId figé sans résultat → résolution dynamique sur l\'arbre véhicule',
        );
        if (refetched && refetched.articles.length > 0) {
          articlesResult = refetched;
          usedNodeIds    = dyn.nodeIds;
          cacheSegmentNodeIds(ktype, sub || slug, dyn.nodeIds);
        }
      }
    }

    // ── MATCHING_V2 (флаг) — уніфікований ланцюг: зв'язаний set P∪M + бінарне рішення ─────
    // Замінює весь блок oemSet/gate/rescousse нижче єдиною точкою входу.
    if (MATCHING_V2()) {
      const ov = await prisma.productKtypeOverride.findMany({
        where: { kTypeNumber: ktype, productId: { in: allInCategory.map(p => p.id) } },
        select: { productId: true, status: true },
      });
      const ovMap = new Map(ov.map(o => [o.productId, o.status]));
      // БІНАРНИЙ гібрид: чутлива (лише OE_BRAND) залежно від категорії відображуваної підкатегорії.
      const sensitive = isSensitiveSlug(sub || slug);
      const genericIds = genericIdsForSlug(sub || slug); // SENSIBLE_V2 : фільтр OE_SET за generic-id (null = pas de curation)
      // MATCHING_V4 (флаг): рушій pair-based (ідентичність legacyArticleId). Off → бінарний V3 без змін.
      // Обидва повертають {product, decision} → той самий override-фільтр нижче. V4 додає .path (трасування).
      const v4on = MATCHING_V4();
      // crossCode À LA DEMANDE : seuls les produits hors canal v4_pair (v3_fallback / chimie) le
      // consomment (decideBinary → getRefs). v4PathOf ne lit que sku/code/slug → l'appeler avec
      // crossCode:null est exact (cf. tests/matching/crosscode-lazy.test.ts). v4 OFF → tout le monde
      // passe par l'OE → chargement complet, comportement d'avant intact.
      const needCross = v4on
        ? allInCategory.filter(p => v4PathOf({ id: p.id, sku: p.sku, code: p.code, crossCode: null, title: p.title }, sub || slug).path !== 'v4_pair')
        : allInCategory;
      const crossRows = needCross.length
        ? await prisma.product.findMany({ where: { id: { in: needCross.map(p => p.id) } }, select: { id: true, crossCode: true } }).catch(() => [])
        : [];
      const crossById = new Map(crossRows.map(r => [r.id, r.crossCode]));
      // Spread : conserve TOUS les champs du DTO, n'ajoute que crossCode (null pour le canal v4_pair,
      // qui ne le lit jamais → verdict identique par construction).
      const withCross = allInCategory.map(p => ({ ...p, crossCode: crossById.get(p.id) ?? null }));
      const results = v4on
        ? await classifyStockV4(ktype, usedNodeIds, withCross, sub || slug, { sensitiveOf: () => sensitive, genericIdsOf: () => genericIds })
        : await classifyStockBinary(ktype, usedNodeIds, withCross, { sensitiveOf: () => sensitive, genericIdsOf: () => genericIds });
      // override 'incompatible' → прибрано; 'compatible' → примусово показано; інакше бінарне рішення.
      const visible = results.filter(r =>
        ovMap.get(r.product.id) !== 'incompatible' &&
        (r.decision.compatible || ovMap.get(r.product.id) === 'compatible'),
      );
      // ── Gate OE (flag MATCHING_OE_GATE, off = inchangé) — cache la sur-largeur (montré via jumeau
      //   cross-réf SANS OE constructeur ni lien propre TecDoc = FP). Fail-open, ne touche pas les
      //   overrides (allowlist reste visible). Cf. lib/matching/oe-gate.ts.
      let visibleG = visible;
      if (MATCHING_OE_GATE() && isOeGateSlug(sub || slug)) {
        const hidden = await oeGateHidden(visible.map(r => r.product), ktype, usedNodeIds);
        if (hidden.size) visibleG = visible.filter(r => ovMap.get(r.product.id) === 'compatible' || !hidden.has(r.product.id));
      }
      // ── Facet « variante de freinage » (flag BRAKE_VARIANT_FILTER, off = inchangé) ──────────────
      // Additif : ajoute `variants` (chips essieu+Ø disque/taille) et filtre optionnel `?variant=`.
      // FN-safe & fail-open (cf. brake-variant-facet). N'affecte QUE les catégories freinage.
      let visibleF = visibleG;
      let brakeVariants: BrakeVariant[] | undefined;
      if (BRAKE_VARIANT_FILTER() && isBrakeVariantSlug(sub || slug)) {
        const variantParam = sp.get('variant');
        const facet = await brakeVariantFacet(visibleG.map(r => r.product), ktype, usedNodeIds, variantParam);
        brakeVariants = facet.variants;
        if (variantParam) {
          const keep = new Set(facet.filtered.map(p => p.id));
          visibleF = visibleG.filter(r => keep.has(r.product.id));
        }
      }
      const totalCountV2 = visibleF.length;
      const totalPagesV2 = Math.max(1, Math.ceil(totalCountV2 / PAGE_SIZE));
      const pagedV2      = visibleF.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      return NextResponse.json({
        ok: true,
        // Бінарно: кожен показаний продукт = compatible. Жодного бейджа ймовірно/невизначено.
        products: pagedV2.map(r => toDTO(r.product, discountPct, userRole, false)),
        totalCount: totalCountV2, totalPages: totalPagesV2, currentPage: page, filtered: true, matchingVersion: v4on ? 'v4' : 'v2',
        ...(brakeVariants ? { variants: brakeVariants } : {}),
      });
    }

    // ── Chemin LEGACY (MATCHING_V2 off) : le scoring OE lit crossCode sur TOUT le stock de la catégorie
    // → chargement complet ici (pas de canal pair-based pour le restreindre). Mort en prod (les
    // préréglages v4_0/v4_1 imposent v2=true) ; conservé à l'identique derrière le flag.
    const legacyCrossRows = await prisma.product
      .findMany({ where: { id: { in: allInCategory.map(p => p.id) } }, select: { id: true, crossCode: true } })
      .catch((): { id: number; crossCode: string | null }[] => []);
    const legacyCrossById = new Map(legacyCrossRows.map(r => [r.id, r.crossCode]));
    const allWithCross = allInCategory.map(p => ({ ...p, crossCode: legacyCrossById.get(p.id) ?? null }));

    // ОСНОВНИЙ oemSet = відфільтрований blocklist під-компонентів (підшипники/сальники/клапани…)
    // → вбиває структурні FP у корені (NRF 320024 на Audi через підшипник ACAUTO).
    // Див. lib/oem-match.ts → buildOemSet.
    const oemSet          = buildOemSet(articlesResult.articles, { excludeSubcomponentOems: true });
    // НЕфільтрований oemSet → служить ЛИШЕ для виявлення продуктів, прибраних blocklist
    // (матчились до фільтра), для linkage-порятунку нижче (анти-хибнонегатив).
    const oemSetFull      = buildOemSet(articlesResult.articles);

    // Два окремі set-и, щоб розрізняти походження кожної матченої réf:
    // articleNumber = aftermarket-код постачальника TecDoc
    // oemNumber     = OEM-референс виробника авто
    // Використовуються діагностикою ТА гейтом «доказ linkage» (структурні хибні позитиви).
    const articleNumberSet = new Set(
      articlesResult.articles.map(a => normalize(a.articleNumber)),
    );
    const oemNumberSet = new Set(
      articlesResult.articles.flatMap(a => a.oemNumbers.map(o => normalize(o.articleNumber))),
    );

    if (process.env.TECDOC_DIAG === '1') {
      // 'both' = колізія: той самий нормалізований рядок в обох set-ах (макс. ризик)
      const diagMatchTrace = allWithCross
        .map(p => {
          const score = matchAndScoreOemSet(p, oemSet, enginePrefix);
          if (score < 0) return null; // pas de match — non pertinent pour le diagnostic
          const matchedRefs = getRefs(p)
            .map(r => normalize(r))
            .filter(n => oemSet.has(n))
            .map(n => ({
              ref:        n,
              provenance: (articleNumberSet.has(n) && oemNumberSet.has(n)) ? 'both'
                        : articleNumberSet.has(n) ? 'articleNumber'
                        : 'oemNumber',
            }));
          return { id: p.id, sku: p.sku, score, matchedRefs: matchedRefs.slice(0, 6) };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      log.info({
        ktype,
        slug,
        sub,
        linkageType,
        resolvedNodeIds:       usedNodeIds,
        enginePrefix,
        totalArticlesFetched:  articlesResult.articles.length,
        totalMatchingArticles: articlesResult.totalMatchingArticles,
        oemSetSize:            oemSet.size,
        articleNumberSetSize:  articleNumberSet.size,
        oemNumberSetSize:      oemNumberSet.size,
        dbStockCount:          allInCategory.length,
        matchedCount:          diagMatchTrace.length,
        diagMatchTrace,
      }, 'PROD_DIAG: category route fetch check');
    }

    const scoreAll = (set: Set<string>) =>
      allWithCross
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
        assemblyGroupNodeIds: usedNodeIds[0],
      }).catch(() => []);
      for (const oem of buildOemSet(fallbackArticles, { excludeSubcomponentOems: true })) {
        oemSet.add(oem);
      }
      for (const oem of buildOemSet(fallbackArticles)) {
        oemSetFull.add(oem);
      }
      scored = scoreAll(oemSet);
    }

    // Сортування: score matching-у DESC, потім розв'язувач Piste 3 за рівного score (PDS > CDS > немає).
    // Статус впливає ЛИШЕ на порядок — ніколи на присутність/відсутність (score незмінний).
    scored.sort((a, b) => (b.score - a.score) || (brandStatusRank(b.p.title) - brandStatusRank(a.p.title)));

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

    // ── Порятунок blocklist (анти-хибнонегатив) ────────────────────────────────
    // Blocklist під-компонентів (фільтрований oemSet) прибирає структурні FP, але СПРАВДІ сумісний
    // продукт може матчити своє авто ЛИШЕ через réf, яку несе під-компонент → його прибрало б
    // помилково. Повертаємо лише ці «прибрані фільтром» продукти (матчили oemSetFull, не oemSet),
    // якщо їхній № артикула РЕАЛЬНО зв'язаний з авто: countArticleVehicleLinkage(sku АБО code, kType) > 0.
    // here=0 → справжній FP, лишається прибраним (NRF 320024 на Audi). Межі: лише прибрані (мало), кеш 24г.
    // → 0 хибних негативів (скан 34 kTypes × 91 категорія).
    const scoredIds = new Set(scored.map(x => x.p.id));
    const removedByBlocklist = allWithCross.filter(p =>
      !scoredIds.has(p.id) &&
      overrideMap.get(p.id) !== 'incompatible' &&
      matchAndScoreOemSet(p, oemSetFull, enginePrefix) >= 0,
    );
    if (removedByBlocklist.length > 0) {
      const rescued = await Promise.all(removedByBlocklist.map(async p => {
        let here = getLinkageCached(p.id, ktype);
        if (here === undefined) { here = await countArticleVehicleLinkage(p.sku ?? p.code ?? '', ktype, linkageType); setLinkageCached(p.id, ktype, here); }
        // Деякі продукти зв'язані через CODE, а не SKU (напр. NRF 32682: sku 326821, code 32682).
        if (here <= 0 && p.code && p.code !== p.sku) { const hc = await countArticleVehicleLinkage(p.code, ktype, linkageType); if (hc > here) here = hc; }
        return { p, here };
      }));
      for (const r of rescued) {
        if (r.here > 0) {
          // Зв'язаний з авто → повернено. Score = з нефільтрованого set, ≥1 (linkage доводить сумісність).
          scored.push({ p: r.p, score: Math.max(1, matchAndScoreOemSet(r.p, oemSetFull, enginePrefix)) });
          log.info({ productId: r.p.id, kType: ktype, here: r.here }, 'BLOCKLIST_RESCUE: retiré par la blocklist mais lié au véhicule → rescapé');
        } else {
          log.info({ productId: r.p.id, kType: ktype }, 'BLOCKLIST_DROP: retiré par la blocklist + non lié (here≤0) → faux positif écarté');
        }
      }
      scored.sort((a, b) => (b.score - a.score) || (brandStatusRank(b.p.title) - brandStatusRank(a.p.title)));
    }

    // ── Gate «preuve de linkage» — УНІВЕРСАЛЬНИЙ анти-хибнопозитивний фільтр ─────────────
    // Корінь проблеми (див. lib/oem-match.ts, docs/structural-fp-fix.md): multi-fit продукт-
    // забруднювач показується, бо його crossCode ділить 1-2 OE-réfs зі статтею node, тоді як
    // його ВЛАСНИЙ номер артикула НЕ прив'язаний до цього авто в TecDoc.
    //
    // УЗАГАЛЬНЕНО (2026-07-01, docs/gate-universel-durabilite.md): гейт більше НЕ залежить від
    // ProductRiskFlag — застосовується до БУДЬ-ЯКОГО продукту (наявного І майбутнього) з ризиковим
    // патерном: score=1, збіг ЛИШЕ через ≤2 спільні OE-réfs (ніколи через власний номер артикула).
    // Для кожного кандидата перевіряємо НАЖИВО реальний linkage до kType (searchType=0):
    //   linkage=0 → приховано (хибний позитив); >0 → показано (реально сумісний); -1 (мережева
    //   помилка) → не діємо (ніколи хибний негатив через збій TecDoc).
    // → Andrij може додати будь-який продукт: більше ніколи такого FP, без ручного flag.
    // Прискорювач: кеш 24h (productId,kType) → амортизує повторні виклики (getLinkageCached).
    // ProductRiskFlag збережено для трасування/аудиту, але це БІЛЬШЕ НЕ умова активації.
    const hiddenByLinkageProof = new Set<number>();
    const gateTargets = scored
      .filter(x => x.score === 1 && overrideMap.get(x.p.id) !== 'incompatible' && overrideMap.get(x.p.id) !== 'compatible')
      .map(x => x.p)
      .filter(p => {
        const matched = [...new Set(getRefs(p).map(normalize).filter(n => oemSet.has(n)))];
        if (matched.length === 0 || matched.length > 2) return false; // ≤2 спільні OE-réfs
        return !matched.some(n => articleNumberSet.has(n));           // збіг ЛИШЕ через OE-номер
      });
    if (gateTargets.length > 0) {
      // ЗАПОБІЖНИК проти хибного негативу (sharePartType): ховаємо ЛИШЕ продукти, чий ТИП відрізняється
      // від категорії. Продукт ПРАВИЛЬНОГО типу, не прив'язаний до авто (напр. колодки BREMBO, що
      // збіглися через спільний OE), лишається показаним — обачність. Ховаються лише забруднювачі
      // ІНШОГО типу (напр. пильник STELLOX у direction, збіг через випадковість OE).
      // genericArticleDescription вже є у articlesResult.articles (fetch principal 'generic') —
      // жодного додаткового виклику TecDoc.
      const refToDescs = new Map<string, Set<string>>();
      for (const a of articlesResult.articles) {
        if (!a.genericArticleDescription) continue;
        for (const o of a.oemNumbers) { const n = normalize(o.articleNumber); const s = refToDescs.get(n) ?? new Set<string>(); s.add(a.genericArticleDescription); refToDescs.set(n, s); }
      }

      const checks = await Promise.all(gateTargets.map(async p => {
        const art = p.sku ?? p.code ?? '';
        // Тип статті(-ей)-джерела для OE-réfs, якими збігся цей продукт.
        const matchedRefs = [...new Set(getRefs(p).map(normalize).filter(n => oemSet.has(n)))];
        const descs = [...new Set(matchedRefs.flatMap(r => [...(refToDescs.get(r) ?? [])]))];
        if (sharePartType(p.title, descs)) return { id: p.id, art, decision: 'show', reason: 'той самий тип' }; // легітимний → ніколи не ховаємо
        // Інший тип → кандидат FP: перевіряємо реальний linkage (кеш за (productId,kType)).
        let here = getLinkageCached(p.id, ktype);
        if (here === undefined) { here = await countArticleVehicleLinkage(art, ktype, linkageType); setLinkageCached(p.id, ktype, here); }
        if (here !== 0) return { id: p.id, art, decision: 'show', reason: `linked (${here})` }; // >0 сумісний ; -1 помилка → не діємо
        // here===0: відрізняємо внутрішній SKU, невідомий TecDoc (global 0 → непереконливо → не ховаємо,
        // безпека FN), від «відомий глобально, але НЕ прив'язаний до ЦЬОГО авто» (= справжній FP → ховаємо).
        let global = getLinkageCached(p.id, 0);
        if (global === undefined) { global = await countArticleVehicleLinkage(art); setLinkageCached(p.id, 0, global); }
        return { id: p.id, art, decision: global > 0 ? 'hide' : 'show', reason: global > 0 ? 'відомий TecDoc, не прив\'язаний' : 'SKU невідомий TecDoc (безпека FN)' };
      }));
      let hidden = 0;
      for (const c of checks) {
        if (c.decision === 'hide') {
          hiddenByLinkageProof.add(c.id);
          hidden++;
          log.info({ productId: c.id, kType: ktype, art: c.art },
            'LINKAGE_PROOF_GATE: тип ≠ категорія + артикул не прив\'язаний до авто → приховано (хибний позитив)');
        }
      }
      log.info({ ktype, slug: sub || slug, candidates: gateTargets.length, hidden },
        'LINKAGE_PROOF_GATE: підсумок запиту (універсальний гейт + запобіжник sharePartType)');
    }

    const productById  = new Map(allInCategory.map(p => [p.id, p]));
    const oemMatched   = new Set(scored.filter(x => x.score >= 1).map(x => x.p.id));
    // score=0 = OEM збігся, але родина двигуна інша → "сумісність до перевірки" (бейдж фронту).
    const uncertainIds = new Set(
      scored.filter(x => x.score === 0 && overrideMap.get(x.p.id) !== 'incompatible').map(x => x.p.id),
    );

    const products = [
      ...scored
        .filter(x => x.score >= 1 && overrideMap.get(x.p.id) !== 'incompatible' && !hiddenByLinkageProof.has(x.p.id))
        .map(x => x.p),
      ...overrides
        .filter(o => o.status === 'compatible' && !oemMatched.has(o.productId))
        .map(o => productById.get(o.productId))
        .filter((p): p is NonNullable<typeof p> => p !== undefined),
      // Депріоритезація score=0 (OEM збігся, але інша родина двигуна) — показуємо В КІНЦІ,
      // НЕ виключаємо. FEBI 108288 (OEM "642") = реальний linkage на 119579 попри код двигуна.
      // Безпечно: жоден підтверджено сумісний продукт ніколи не ховається; 'incompatible' override
      // лишається єдиним механізмом приховування.
      // ОСТАТОЧНЕ рішення (не тимчасове): депріоритезація — постійна поведінка.
      //   Patrik підтвердив, що TecAlliance НЕ звіряє OEM поштучно на боці постачальника,
      //   тож декалаж OEM/kType (як 108288) — структурний, а не поодинокий випадок.
      //   Виключати такі збіги було б надто агресивно; показуємо в кінці списку.
      ...scored
        .filter(x => x.score === 0 && overrideMap.get(x.p.id) !== 'incompatible')
        .map(x => x.p),
    ];
    const totalCount = products.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
    const paged      = products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

    return NextResponse.json({
      ok: true,
      products:    paged.map(p => toDTO(p, discountPct, userRole, uncertainIds.has(p.id))),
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
  compatibilityUncertain = false,
  compatibility?: { level: string; label: string | null; firm: boolean },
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
    compatibilityUncertain,
    ...(compatibility ? { compatibility } : {}),
  };
}
