/**
 * SANTÉ DU MATCHING — tableau de bord unique, exécuté DEPUIS L'APP.
 *
 * Pourquoi cette route existe : la base de production est IP-whitelistée, donc les mesures ne sont
 * lançables ni depuis un runner CI, ni depuis un poste non autorisé — le système était piloté à
 * l'aveugle. L'app, elle, a l'accès. Cet endpoint rend donc lisible, dans un navigateur, ce qui exigeait
 * jusqu'ici un script et un accès direct : couverture des cotes locales, effondrement d'identité,
 * catégories tronquées, désaccords d'universalité, volume d'overrides.
 *
 * LECTURE SEULE. Aucune écriture, aucun appel TecDoc (donc aucun quota consommé), aucune décision de
 * matching. Sûr à appeler en production à tout moment.
 *
 * GARDE : même schéma que l'endpoint explain — 404 si MATCHING_EXPLAIN_ENABLED est off ou si l'en-tête
 * `x-explain-secret` est absent/incorrect (on ne révèle jamais l'existence de la route).
 *
 *   curl -s -H "x-explain-secret: $SECRET" https://partsline.net/api/admin/matching/health | jq
 */
import { NextResponse, type NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getMatchingConfig, effectiveConfigPublic } from '@/lib/matching/config';
import { v4PathOf, V4_RESOLUTION_VERSION } from '@/lib/matching/v4';
import { isUniversalCategory, auditUniversalMismatch } from '@/lib/matching/universal';
import { isBrakeVariantSlug } from '@/lib/matching/brake-variant-facet';
import { extractDimsFromText, isUsableForGate } from '@/lib/matching/dimension-extract';
import { SLUG_NODEID_OVERRIDE } from '@/lib/category-match';
import rawIndex from '@/lib/matching/sku-legacy-index.json';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const notFound = () => new NextResponse('Not Found', { status: 404 });
function secretOk(got: string | null): boolean {
  const want = getMatchingConfig().explain.secret;
  if (!want || !got || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

/** Groupes de SKU à identité STRICTEMENT identique — indiscernables par le moteur (calcul statique). */
function identityCollapse(): { groups: number; skus: number; sample: string[][] } {
  const skus = (rawIndex as unknown as { skus: Record<string, number[]> }).skus;
  const byKey = new Map<string, string[]>();
  for (const [sku, ids] of Object.entries(skus)) {
    if (!ids?.length) continue;
    const k = [...ids].sort((a, b) => a - b).join(',');
    (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(sku);
  }
  const multi = [...byKey.values()].filter(v => v.length > 1);
  return {
    groups: multi.length,
    skus: multi.reduce((s, v) => s + v.length, 0),
    sample: multi.sort((a, b) => b.length - a.length).slice(0, 10).map(v => v.sort()),
  };
}

export async function GET(req: NextRequest) {
  if (!getMatchingConfig().explain.enabled || !secretOk(req.headers.get('x-explain-secret'))) return notFound();

  try {
    const [products, cats, overrides] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
        select: { id: true, sku: true, code: true, title: true, description: true, categoryId: true },
      }),
      prisma.category.findMany({ select: { id: true, slug: true } }),
      prisma.productKtypeOverride.groupBy({ by: ['status'], _count: { _all: true } }).catch(() => []),
    ]);
    const slugOf = new Map(cats.map(c => [c.id, c.slug]));

    // ── Couverture des cotes LOCALES par catégorie (plafond de ce qu'un chip peut discriminer) ──
    const per = new Map<string, { n: number; dims: number; chip: boolean; v3: number }>();
    let totDims = 0;
    for (const p of products) {
      const slug = slugOf.get(p.categoryId) ?? '(sans-catégorie)';
      const a = per.get(slug) ?? { n: 0, dims: 0, chip: isBrakeVariantSlug(slug), v3: 0 };
      a.n++;
      if (isUsableForGate(extractDimsFromText(p.description))) { a.dims++; totDims++; }
      if (v4PathOf({ id: p.id, sku: p.sku, code: p.code, crossCode: null, title: p.title }, slug).path !== 'v4_pair') a.v3++;
      per.set(slug, a);
    }

    // ── Désaccords d'universalité slug ↔ id (à réconcilier ; l'union tranche, rien n'est masqué) ──
    const mismatch: Record<string, string> = {};
    for (const p of products) {
      const slug = slugOf.get(p.categoryId) ?? '';
      const m = auditUniversalMismatch(slug, p.categoryId);
      if (m) mismatch[`${slug}#${p.categoryId}`] = m;
    }

    // ── Catégories tronquées par construction (override nodeIds = []) → 0 résultat, toujours ──
    const truncated = Object.entries(SLUG_NODEID_OVERRIDE)
      .filter(([, ids]) => Array.isArray(ids) && ids.length === 0)
      .map(([slug]) => ({ slug, enStock: per.get(slug)?.n ?? 0 }));

    const collapse = identityCollapse();
    const byCategory = [...per].map(([slug, a]) => ({
      slug, produits: a.n, cotesExploitables: a.dims,
      tauxCotes: a.n ? Math.round((100 * a.dims) / a.n) : 0,
      chipsActifs: a.chip, canalV3: a.v3, universel: isUniversalCategory(slug),
    })).sort((x, y) => y.produits - x.produits);

    return NextResponse.json({
      ok: true,
      generatedAt: new Date().toISOString(),
      config: effectiveConfigPublic(),
      index: { resolutionVersion: V4_RESOLUTION_VERSION },
      stock: {
        total: products.length,
        cotesExploitables: totDims,
        tauxCotesGlobal: products.length ? Math.round((100 * totDims) / products.length) : 0,
        canalV3: byCategory.reduce((s, c) => s + c.canalV3, 0),
      },
      // Le levier « chips » ne peut discriminer que ce qui a des cotes : ce taux en est le plafond.
      effondrementIdentite: collapse,
      categoriesTronquees: truncated,
      universaliteDesaccords: { total: Object.keys(mismatch).length, detail: Object.fromEntries(Object.entries(mismatch).slice(0, 40)) },
      overrides: Object.fromEntries((overrides as Array<{ status: string; _count: { _all: number } }>).map(o => [o.status, o._count._all])),
      byCategory,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message.slice(0, 200) }, { status: 503 });
  }
}
