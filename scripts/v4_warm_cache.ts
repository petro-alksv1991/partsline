// Préchauffage des caches persistants pour les véhicules les plus recherchés.
// Peuple la DB → toute instance prod lit le cache dès le 1er hit → PAS de cold (ni ~7s de build)
// sur les véhicules populaires. Aucun impact matching (ne fait que pré-remplir les caches lus par le
// runtime : mêmes fonctions, mêmes clés de cache que la route ; seul le MOMENT du build change).
//
// DEUX caches, correspondant aux deux canaux de classifyStockV4 :
//   1. V4 pair-based  → TecdocLinkedSetCache clé `v4|kType|version`     (getLinkedLegacyIds)
//   2. V3 par catégorie → TecdocLinkedSetCache clé `kType|nodeIds|version` (getCachedLinkedSet)
// Le canal 2 était le TROU : ~60% des catégories contiennent ≥1 SKU sans identité pair-based
// (v3_fallback ou chimie), et chacune déclenche un build TecDoc paginé P∪M à la 1re recherche du
// véhicule — sérialisés 3 par 3 par le limiteur de lib/matching/cache.ts. C'est le « lent à la
// PREMIÈRE recherche d'une plaque ». On les construit ici, hors requête utilisateur.
//
// NB volontaire : on ne touche PAS au limiteur de concurrence (3) de lib/matching/cache.ts. Monter la
// pression sur TecAlliance ferait risquer des réponses tronquées, et fetchAllArticles avale les erreurs
// page par page (`.catch(() => null)`) → un throttling produirait un set lié VIDE = faux négatifs
// silencieux. Le préchauffage déplace le coût, il ne l'accélère pas de force.
//
// À lancer après chaque déploiement / refresh TecDoc (cron), ou ponctuellement.
//   DATABASE_URL=<prod DO> npx tsx scripts/v4_warm_cache.ts [N=200] [--v4-only|--v3-only]
import { readFileSync } from 'node:fs';
// .env pour les clés TecDoc ; DATABASE_URL vient de l'environnement (prod), PAS écrasé.
for (const ln of readFileSync('.env', 'utf8').split('\n')) {
  const m = ln.match(/^\s*([A-Z_0-9]+)\s*=\s*(.*)$/);
  if (m && m[1] !== 'DATABASE_URL' && !process.env[m[1]]) process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
}
import { prisma } from '../lib/prisma';
import { getLinkedLegacyIds, v4PathOf } from '../lib/matching/v4';
import { getEngineIds } from '../lib/matching/engine';
import { getCachedLinkedSet } from '../lib/matching/cache';
import { resolveNodeIds } from '../lib/category-match';

const args = process.argv.slice(2);
const N = parseInt(args.find(a => /^\d+$/.test(a)) ?? '200', 10);
const V4_ONLY = args.includes('--v4-only');
const V3_ONLY = args.includes('--v3-only');
const POOL = 3; // doux pour TecAlliance (chaque build utilise déjà un pool interne)

// Catégories universelles — IDENTIQUE à UNIVERSAL_CATEGORY_IDS de app/api/search/results/route.ts.
// Ces produits ne sont jamais classés par véhicule → leur catégorie ne déclenche aucun build.
const UNIVERSAL_CATEGORY_IDS = new Set([40, 41, 42, 43, 44, 45, 46, 47, 127, 128, 129, 98, 99, 100, 101, 104, 105, 106, 107]);

/**
 * Slugs dont la classification passera par le canal V3 (donc par getCachedLinkedSet, donc par un build
 * réseau). Reproduit exactement le partitionnement de classifyStockV4 : tout produit hors v4_pair
 * (v3_fallback OU excluded_chemistry) y va. Indépendant du véhicule → calculé une seule fois.
 */
async function slugsNeedingV3Build(): Promise<string[]> {
  const [products, cats] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true, OR: [{ quantityStock: { gt: 0 } }, { quantityStore: { gt: 0 } }] },
      select: { id: true, sku: true, code: true, title: true, categoryId: true },
    }),
    prisma.category.findMany({ select: { id: true, slug: true } }),
  ]);
  const slugByCatId = new Map(cats.map(c => [c.id, c.slug]));
  const need = new Set<string>();
  for (const p of products) {
    if (UNIVERSAL_CATEGORY_IDS.has(p.categoryId)) continue;
    const slug = slugByCatId.get(p.categoryId) ?? '';
    if (!slug || need.has(slug)) continue;
    // crossCode:null volontaire — v4PathOf ne lit que sku/code/slug (cf. tests crosscode-lazy).
    if (v4PathOf({ id: p.id, sku: p.sku, code: p.code, crossCode: null, title: p.title }, slug).path !== 'v4_pair') {
      need.add(slug);
    }
  }
  return [...need];
}

(async () => {
  const host = (() => { try { return new URL(process.env.DATABASE_URL ?? '').hostname; } catch { return '?'; } })();
  console.log(`[garde-fou] DB host=${host} · préchauffage top ${N} véhicules${V4_ONLY ? ' (V4 seul)' : V3_ONLY ? ' (V3 seul)' : ''}`);

  const rows = await prisma.$queryRawUnsafe<Array<{ kt: number; l: bigint }>>(
    `SELECT "kTypeNumber" AS kt, sum(lookups) AS l FROM "VehicleLookupCache" GROUP BY "kTypeNumber" ORDER BY l DESC LIMIT ${N}`,
  );
  console.log(`${rows.length} kTypes à préchauffer`);

  const v3Slugs = V4_ONLY ? [] : await slugsNeedingV3Build();
  if (!V4_ONLY) console.log(`${v3Slugs.length} catégories déclenchent un build V3 par véhicule → ${rows.length * v3Slugs.length} sets à peupler au total`);

  let done = 0, ms = 0, v3ok = 0, v3err = 0;
  for (let i = 0; i < rows.length; i += POOL) {
    await Promise.all(rows.slice(i, i + POOL).map(async r => {
      const kt = Number(r.kt); const t0 = Date.now();
      const eids = await getEngineIds(kt).catch(() => [] as number[]);

      if (!V3_ONLY) await getLinkedLegacyIds(kt, [1], eids).catch(() => {}); // effet de bord : build full + persist DB

      // Canal V3 : un set lié par (kType, nodeIds de la catégorie). Séquentiel par véhicule — le
      // limiteur interne (3) borne déjà la charge TecAlliance ; inutile d'empiler ici.
      for (const slug of v3Slugs) {
        const { nodeIds } = await resolveNodeIds(kt, slug).catch(() => ({ nodeIds: [] as number[] }));
        if (!nodeIds.length) continue;                       // catégorie non applicable à ce véhicule
        const ok = await getCachedLinkedSet(kt, nodeIds, eids).then(() => true).catch(() => false);
        if (ok) v3ok++; else v3err++;
      }

      const dt = Date.now() - t0; ms += dt;
      console.log(`  ✓ kt${kt} (${(dt / 1000).toFixed(1)}s)`);
    }));
    done += Math.min(POOL, rows.length - i);
  }
  console.log(`\n✅ ${done} véhicules préchauffés · ${(ms / 1000 / Math.max(1, done)).toFixed(1)}s/véh moyen`);
  if (!V4_ONLY) console.log(`   canal V3 : ${v3ok} sets peuplés · ${v3err} échecs (re-tentés au prochain passage)`);
  await prisma.$disconnect();
})().catch(e => { console.error('ERR', e); process.exit(1); });
