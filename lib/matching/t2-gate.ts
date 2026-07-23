/**
 * MATCHING_T2_GATE — gate dimensionnel runtime (freinage), NÉGATIF-only (ne peut que MASQUER → sentinel-safe
 * par direction). N'agit QUE sur les SKU montrés via PROXY (jumeau, own NON lié) ; jamais sur un own-link
 * (le lien propre TecDoc est autoritaire). Fail-open TOTAL sur donnée absente (jamais masquer sans preuve).
 *
 * Mécanique : dims PROPRES du SKU (own legacyIds, sinon son article via ref) comparées aux dims des variantes
 * LIÉES au véhicule (fetchBrakeCritMap). Le SKU est caché SSI il a des dims exploitables ET ne correspond à
 * AUCUNE variante liée (mismatch dur). Cache persistant des critères par legacyArticleId (ArticleCriteriaCache).
 *
 * ⚠️ TOLÉRANCE : ±4mm (T2_DIM_TOL_MM = tolérance VARIANTE éprouvée, brake-variants.ts) et NON ±0.5mm comme
 * proposé — deux plaquettes de la MÊME variante varient jusqu'à ~3mm selon la marque ; ±0.5mm masquerait des
 * variantes génuines (FN). On ne cache QUE si le SKU est > tol de TOUTE variante liée (= variante physiquement
 * différente, ex. SB24008 L102 vs pads 137-172). Choix documenté ; un ±0.5mm serait un one-liner (constante).
 */
import { fetchBrakeCritMap, fetchArticleBrakeCritRaw, fetchSkuBrakeCrit, getTecdocVersion } from './engine';
import { prisma } from '../prisma';
import type { BrakeCrit } from './brake-variants';

export const T2_GATE_SLUGS = new Set(['plaquettes-de-frein', 'disques-de-frein']);
export const isT2Slug = (slug: string): boolean => T2_GATE_SLUGS.has(slug);
export const T2_DIM_TOL_MM = 4;

/** Dims exploitables = un Ø disque OU ≥2 des (l,w,h) (une seule dim ne discrimine pas). */
const usable = (c?: BrakeCrit | null): c is BrakeCrit => !!c && (c.disc != null || [c.l, c.w, c.h].filter(x => x != null).length >= 2);

/** Le SKU POURRAIT-il être la même pièce qu'un article lié ? (essieu concordant + toutes dims partagées ≤ tol) */
export function couldMatch(sku: BrakeCrit, lk: BrakeCrit, tol: number): boolean {
  if (sku.axle && lk.axle && sku.axle !== lk.axle) return false;
  const near = (a: number | null, b: number | null) => a == null || b == null || Math.abs(a - b) <= tol;
  let shared = false;
  if (sku.disc != null && lk.disc != null) { shared = true; if (Math.abs(sku.disc - lk.disc) > tol) return false; }
  for (const k of ['l', 'w', 'h'] as const) { if (sku[k] != null && lk[k] != null) { shared = true; if (!near(sku[k], lk[k])) return false; } }
  return shared; // ≥1 dim partagée ET toutes concordantes → même variante plausible
}

// ── Cache PERSISTANT des critères par legacyArticleId (mem → ArticleCriteriaCache → TecDoc) ──
const memCrit = new Map<number, BrakeCrit>();
export async function getArticleCrit(legacyIds: number[]): Promise<Map<number, BrakeCrit>> {
  const version = await getTecdocVersion().catch(() => 'v');
  const out = new Map<number, BrakeCrit>(); const missing: number[] = [];
  for (const id of new Set(legacyIds)) { if (!Number.isFinite(id)) continue; const m = memCrit.get(id); if (m) out.set(id, m); else missing.push(id); }
  const toFetch: number[] = [];
  if (missing.length) {
    let rows: { cacheKey: string; payload: unknown }[] = [];
    try { rows = await prisma.articleCriteriaCache.findMany({ where: { cacheKey: { in: missing.map(id => `${id}|${version}`) } }, select: { cacheKey: true, payload: true } }); } catch { /* DB down → fetch */ }
    const byKey = new Map(rows.map(r => [r.cacheKey, r.payload as unknown as BrakeCrit]));
    for (const id of missing) { const c = byKey.get(`${id}|${version}`); if (c) { memCrit.set(id, c); out.set(id, c); } else toFetch.push(id); }
  }
  if (toFetch.length) {
    let raw: Map<number, BrakeCrit>;
    try { raw = await fetchArticleBrakeCritRaw(toFetch); } catch { raw = new Map(); }
    for (const id of toFetch) {
      const c = raw.get(id) ?? { axle: null, disc: null, l: null, w: null, h: null };
      memCrit.set(id, c); out.set(id, c);
      prisma.articleCriteriaCache.upsert({ where: { cacheKey: `${id}|${version}` }, update: { payload: c as object, createdAt: new Date() }, create: { cacheKey: `${id}|${version}`, legacyArticleId: id, tecdocVersion: version, payload: c as object } }).catch(() => {});
    }
  }
  return out;
}

export interface T2Product { id: number; sku: string | null; code: string | null; title: string; own: number[]; primary: number[]; tolerant: number[] }
export interface T2Result { hidden: Set<number>; failOpen: number; failOpenIds: Set<number>; evaluated: number; proxies: number }

/**
 * Ensemble des productId à CACHER par le gate T2 (mismatch dimensionnel dur). Fail-open partout.
 * @param products SKU v4_pair de la catégorie freinage (avec own/primary/tolerant)
 * @param linked   set legacyArticleId liés au véhicule (P∪M) déjà calculé par classifyStockV4
 */
export async function t2GateHidden(products: T2Product[], kType: number, nodeIds: number[], engineIds: number[] | undefined, linked: Set<number>): Promise<T2Result> {
  const hidden = new Set<number>(); const failOpenIds = new Set<number>(); let evaluated = 0;
  // CORRECTIF (réconciliation R1) : proxy = AFFICHÉ via jumeau/tolerant (pMatch||tMatch) ET own non lié — et NON
  // « own non lié » seul, qui incluait les NONE (own∉lié ET jumeau∉lié = JAMAIS affichés → ~34k évaluations
  // inutiles, cf. docs/T2_RECONCILIATION.md). Verdict-préservant : la garde `ok && t2Hidden` de classifyStockV4
  // n'a jamais caché de NONE (ok=false), donc le set affiché est identique ; on supprime juste le travail inutile.
  const proxies = products.filter(p =>
    !p.own.some(id => linked.has(id)) && (p.primary.some(id => linked.has(id)) || p.tolerant.some(id => linked.has(id))));
  if (!proxies.length) return { hidden, failOpen: 0, failOpenIds, evaluated: 0, proxies: 0 };
  const allFailOpen = (): T2Result => { for (const p of proxies) failOpenIds.add(p.id); return { hidden, failOpen: proxies.length, failOpenIds, evaluated: 0, proxies: proxies.length }; };

  let linkedCrits: BrakeCrit[];
  try { linkedCrits = [...(await fetchBrakeCritMap(kType, nodeIds, { engineIds })).values()].filter(usable); }
  catch { return allFailOpen(); }                                            // fail-open (critères véhicule indisponibles)
  if (!linkedCrits.length) return allFailOpen();                             // pas de dims véhicule → fail-open

  // dims PROPRES : own-présent via getArticleCrit(own) ; own-absent via l'article du ref (fetchSkuBrakeCrit)
  const ownIds = proxies.flatMap(p => p.own);
  const ownCrit = ownIds.length ? await getArticleCrit(ownIds).catch(() => new Map<number, BrakeCrit>()) : new Map<number, BrakeCrit>();
  const noOwn = proxies.filter(p => p.own.length === 0).map(p => ({ ref: p.sku || p.code || '', title: p.title })).filter(x => x.ref);
  let byRef = new Map<string, BrakeCrit>();
  if (noOwn.length) { try { byRef = await fetchSkuBrakeCrit(noOwn); } catch { /* fail-open */ } }

  for (const p of proxies) {
    let skuCrit: BrakeCrit | undefined;
    if (p.own.length) { for (const id of p.own) { const c = ownCrit.get(id); if (usable(c)) { skuCrit = c; break; } } }
    else skuCrit = byRef.get(p.sku || p.code || '');
    if (!usable(skuCrit)) { failOpenIds.add(p.id); continue; }               // pas de dims SKU → fail-open
    evaluated++;
    if (!linkedCrits.some(lk => couldMatch(skuCrit as BrakeCrit, lk, T2_DIM_TOL_MM))) hidden.add(p.id); // mismatch dur → cacher
  }
  return { hidden, failOpen: failOpenIds.size, failOpenIds, evaluated, proxies: proxies.length };
}
